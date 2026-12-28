// @description WebMCP 工具定义的单一真源
// 三处共用这一份，保证「浏览器里注册的工具」「机器可读清单」「给 agent 的说明书」不会互相脱节：
//   - 浏览器端：app/composables/useWebMcp.ts 按这里的定义把工具注册到 document.modelContext
//   - 服务端：server/utils/webmcp-manifest.ts 把这里的定义（去掉执行函数）输出成 /.well-known/webmcp 与 /.well-known/webmcp.json
//   - 说明书：public/.well-known/webmcp.md 给 agent 读；scripts/check-webmcp.ts 会核对它与这里的工具名一致
// 约定沿用旧站：工具不抛错，统一返回 { content: [{ type: 'text', text }] }，text 恒为 JSON 字符串——
//   成功 { ok: true, data }；失败 { ok: false, error: { code, message } } 且 isError: true（message 是中文原因）
// 鉴权（2026-12-28 用户要求「WebMCP 一律改为用密钥来使用」）：
//   公开工具（auth 为 public）不需要身份。管理类 / 超管类工具的请求只带 AI 密钥（请求头 Authorization: Bearer sk-…），
//   故意不带浏览器的登录 cookie——AI 助手能做什么只取决于配置给它的那把密钥，与这个浏览器里有没有登录后台无关。
//   密钥由浏览器端注入（setWebMcpApiKeyProvider，见 app/composables/useWebMcp.ts），后端 requireAuth / requireSuperAdmin
//   以密钥创建者的身份与角色把关（只读密钥做写操作 → 403）。工具自己不做权限判断，只靠「这个浏览器配置了什么身份的密钥」决定挂不挂
// 本文件不依赖 Nuxt 的自动导入（服务端、浏览器端、校验脚本都会直接引用它），只用全局 fetch

/** 工具的使用门槛：public 不用登录；admin 要登录；super 仅超级管理员 */
export type WebMcpAuth = 'public' | 'admin' | 'super'

/** 调用接口失败时的错误码。INVALID_ARGUMENT 是工具入口自己挡下的参数错误，其余按接口的 HTTP 状态码映射 */
export type WebMcpErrorCode =
  | 'INVALID_ARGUMENT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'BAD_REQUEST'
  | 'HTTP_ERROR'
  | 'INTERNAL_ERROR'

/** WebMCP 工具的返回值 */
export interface WebMcpToolResponse {
  content: Array<{ type: 'text'; text: string }>
  isError?: boolean
}

/** 一个工具的完整定义 */
export interface WebMcpToolDef {
  /** 工具名：ASCII 字母、数字、下划线、连字符、点，1～128 个字符，全站唯一 */
  name: string
  /** 给 agent 看的说明：做什么、参数从哪来、调用前先调什么 */
  description: string
  /** 入参的 JSON Schema */
  inputSchema?: Record<string, unknown>
  /** 行为提示：readOnlyHint 只读不改数据；consequentialHint 有重大的、不可逆的影响（删除 / 覆盖）。只是给 agent 的提示，不是权限控制 */
  annotations?: { readOnlyHint?: boolean; consequentialHint?: boolean }
  auth: WebMcpAuth
  /** 对应的 HTTP 接口。给拿 AI 密钥直接调接口的 agent 用（{x} 表示路径参数，?后是查询参数） */
  http: { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: string }
  /** 一句话中文用途，机器可读清单用 */
  summary: string
  /** 真正执行：调用后端接口，永远返回 WebMcpToolResponse，不抛错 */
  execute: (args: any) => Promise<WebMcpToolResponse>
}

/** 机器可读清单里的一个工具（比完整定义少了执行函数，多了顺序号） */
export type WebMcpToolMeta = Omit<WebMcpToolDef, 'execute'> & { index: number }

/** 接口调用失败。code 会原样放进工具返回值的 error.code */
class ToolError extends Error {
  code: WebMcpErrorCode
  constructor(code: WebMcpErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

/** 把接口的 HTTP 状态码翻成工具错误码 */
function mapStatusToCode(status: number): WebMcpErrorCode {
  if (status === 401) return 'UNAUTHORIZED'
  if (status === 403) return 'FORBIDDEN'
  if (status === 404) return 'NOT_FOUND'
  if (status === 422) return 'VALIDATION_FAILED'
  if (status === 400 || status === 413) return 'BAD_REQUEST'
  return 'HTTP_ERROR'
}

/** 从接口的错误响应里挑一句人能看懂的原因：优先 statusMessage，其次是校验错误列表 */
function pickErrorMessage(data: unknown, status: number): string {
  if (typeof data === 'object' && data !== null) {
    const err = data as { statusMessage?: unknown; message?: unknown; errors?: unknown }
    if (typeof err.statusMessage === 'string' && err.statusMessage) return err.statusMessage
    if (typeof err.message === 'string' && err.message) return err.message
    if (Array.isArray(err.errors)) return err.errors.map(String).slice(0, 5).join('；')
  }
  return `接口返回 HTTP ${status}`
}

/** 管理类工具请求时带哪把 AI 密钥。由浏览器端注入（见 setWebMcpApiKeyProvider）；没人注入时返回 null，管理类工具的请求会被入口拦下 */
let webMcpApiKey: () => string | null = () => null

/**
 * @description 注入「取 AI 密钥」的函数，只该由浏览器端的 useWebMcp.ts 调用一次
 * @param provider 返回本地保存的密钥明文；没配置返回 null
 */
export function setWebMcpApiKeyProvider(provider: () => string | null): void {
  webMcpApiKey = provider
}

/** 读完一次接口响应：能解析成 JSON 就返回 JSON，否则返回原始文本；状态码不是 2xx 时抛 ToolError */
async function readResponse(res: Response): Promise<unknown> {
  const raw = await res.text()
  let data: unknown = null
  try {
    data = raw ? JSON.parse(raw) : null
  } catch {
    data = raw
  }
  if (!res.ok) throw new ToolError(mapStatusToCode(res.status), pickErrorMessage(data, res.status))
  return data
}

/**
 * @description 调用本站接口。JSON 请求体自动序列化；失败时抛 ToolError（由 defineTool 统一接住）
 * @param path 以 / 开头的站内路径
 * @param options method 请求方法；body JSON 请求体；formData 要走 multipart 时传它（如上传 PDF）；
 *               auth 这把工具的身份门槛——公开工具必须显式写 'public'，其余一律凭 AI 密钥
 * @returns 接口返回的 JSON（解析不出 JSON 时是原始文本）
 */
async function apiFetch(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; formData?: FormData; auth?: WebMcpAuth } = {},
): Promise<unknown> {
  // 没写 auth 的调用一律按「需要 AI 密钥」处理：以后新加工具忘了标 public，宁可多要一把密钥，也不会把管理接口敞开
  const auth = options.auth ?? 'admin'
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {}
  let body: BodyInit | undefined
  if (options.formData) {
    body = options.formData
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  if (auth === 'public') {
    return readResponse(await fetch(path, { method, headers, body, credentials: 'same-origin' }))
  }

  const apiKey = webMcpApiKey()
  if (!apiKey) {
    throw new ToolError('UNAUTHORIZED', '这个浏览器还没有配置 AI 密钥，管理类工具不可用：请管理员在后台「密钥」页的「WebMCP 用的密钥」里保存一把密钥')
  }
  headers['Authorization'] = `Bearer ${apiKey}`
  // credentials: 'omit' —— 只凭密钥，不带这个浏览器里的登录 cookie
  return readResponse(await fetch(path, { method, headers, body, credentials: 'omit' }))
}

/** 读一个必填的字符串参数 */
function readString(args: Record<string, unknown>, key: string): string {
  const v = args[key]
  if (typeof v !== 'string' || !v.trim()) throw new ToolError('INVALID_ARGUMENT', `参数 ${key} 必须是非空字符串`)
  return v.trim()
}

/** 读一个必填的枚举参数 */
function readEnum<T extends string>(args: Record<string, unknown>, key: string, allowed: readonly T[]): T {
  const v = args[key]
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    throw new ToolError('INVALID_ARGUMENT', `参数 ${key} 只能是 ${allowed.join(' / ')}`)
  }
  return v as T
}

/** 读一个必填的对象参数 */
function readObject(args: Record<string, unknown>, key: string): Record<string, unknown> {
  const v = args[key]
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ToolError('INVALID_ARGUMENT', `参数 ${key} 必须是一个对象`)
  return v as Record<string, unknown>
}

/** 读一个可选的整数参数，带范围 */
function readOptionalInt(args: Record<string, unknown>, key: string, min: number, max: number): number | undefined {
  const v = args[key]
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw new ToolError('INVALID_ARGUMENT', `参数 ${key} 必须是 ${min}～${max}之间的整数`)
  }
  return v
}

/** 失败统一出口：把任何异常变成带错误码的返回值 */
function errorResponse(e: unknown): WebMcpToolResponse {
  const code: WebMcpErrorCode = e instanceof ToolError ? e.code : 'INTERNAL_ERROR'
  const message = e instanceof Error ? e.message : String(e)
  return {
    content: [{ type: 'text', text: JSON.stringify({ ok: false, error: { code, message } }) }],
    isError: true,
  }
}

/**
 * @description 工具工厂：把 run 的结果包成统一返回值，run 抛出的任何异常都接住
 * @param def 除 execute 以外的全部定义；run 是真正的业务调用
 * @returns 完整的工具定义
 */
function defineTool(def: {
  name: string
  summary: string
  description: string
  inputSchema?: Record<string, unknown>
  annotations?: { readOnlyHint?: boolean; consequentialHint?: boolean }
  auth: WebMcpAuth
  http: { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: string }
  run: (args: Record<string, unknown>) => Promise<unknown>
}): WebMcpToolDef {
  return {
    name: def.name,
    description: def.description,
    inputSchema: def.inputSchema,
    annotations: def.annotations,
    auth: def.auth,
    http: def.http,
    summary: def.summary,
    async execute(args: any): Promise<WebMcpToolResponse> {
      try {
        const data = await def.run(args ?? {})
        return { content: [{ type: 'text', text: JSON.stringify({ ok: true, data: data === undefined ? null : data }) }] }
      } catch (e) {
        return errorResponse(e)
      }
    },
  }
}

// ---- 几个工具共用的参数定义 ----
const SUBJECT_PARAM = {
  type: 'string',
  description: '科目代码：dianqi 发电厂电气部分 / falv 电力法律法规 / xiandai 线性代数 / redian 热电转换 / sixiu 思想道德与法治 / wulianwang 物联网 / shengwuzhi 生物质 / dianlidianzi 电力电子。以 list_subjects 返回的 code 为准',
}
const MODE_PARAM = {
  type: 'string',
  enum: ['quiz', 'recite'],
  description: '题库类别：quiz 答题题库，recite 背诵题库',
}
const BANK_ID_PARAM = {
  type: 'string',
  description: '题库 id，形如 quiz:dianqi:发电厂电气_第一章。必须取自 list_banks 的返回，不要自己拼',
}
const BANK_PARAM = {
  type: 'object',
  description:
    '完整的题库 JSON 对象：{ meta: { title（必填）, source?, note? }, llm_prompt?, questions: [...] }。'
    + '每道题：type 为 single 单选 / multiple 多选 / gap 填空 / short 简答；title 题干（支持 $…$ 行内公式与 $$…$$ 独立公式）；'
    + '选择题要有 options: [{ key: "A", text }]；answer 选择题是选项 key 字符串（多选如 "ABD"），填空是字符串数组（每空一个）或字符串，简答是非空字符串；'
    + '可选 analysis 解析、answerText 简答答案正文、titleImg / answerImg / analysisImg 配图路径、titleCode / answerCode / analysisCode 代码块。'
    + '单份题库不超过 2MB。可先调 validate_bank 预检',
}
const BANK_FORMAT_SHORT = '题库 JSON 的结构见 validate_bank 的参数说明。'

/**
 * 全部工具。顺序即说明书与机器可读清单里的顺序
 * 分三组：公开只读（全站每页都挂）→ 需登录（只在后台页挂）→ 仅超管（只在后台页挂）
 */
export const WEBMCP_TOOLS: WebMcpToolDef[] = [
  // ===================== 一、公开、只读：不用登录，全站每页都挂 =====================
  defineTool({
    name: 'list_subjects',
    summary: '列出科目，以及每个科目在答题 / 背诵 / 知识点三种模式下各有多少题库、多少题',
    description:
      '列出本站全部科目（code、名称、一句话简介）以及每个科目在答题 / 背诵 / 知识点三种模式下各有多少题库、多少题。'
      + '调用其它工具前先用它确认科目代码（subject 参数）。',
    auth: 'public',
    http: { method: 'GET', path: '/api/subjects' },
    annotations: { readOnlyHint: true },
    run: () => apiFetch('/api/subjects', { auth: 'public' }),
  }),
  defineTool({
    name: 'list_banks',
    summary: '列出某科目、某模式下的全部题库（不含题目正文）',
    description:
      '列出指定科目在指定模式（答题 quiz / 背诵 recite）下的全部题库：id、标题、题数、来源、备注、更新时间。'
      + '只读索引，不含题目正文——要题目请拿 id 再调 get_bank。',
    inputSchema: {
      type: 'object',
      properties: { subject: SUBJECT_PARAM, mode: MODE_PARAM },
      required: ['subject', 'mode'],
      additionalProperties: false,
    },
    auth: 'public',
    http: { method: 'GET', path: '/api/banks?subject={subject}&mode={mode}' },
    annotations: { readOnlyHint: true },
    run: (args) => {
      const subject = readString(args, 'subject')
      const mode = readEnum(args, 'mode', ['quiz', 'recite'] as const)
      return apiFetch(`/api/banks?subject=${encodeURIComponent(subject)}&mode=${mode}`, { auth: 'public' })
    },
  }),
  defineTool({
    name: 'get_bank',
    summary: '读取一个题库的内容（题数多时可分段取）',
    description:
      '读取指定题库：返回 { id, total 题数, offset, truncated 是否只取了一段, bank: { meta, llm_prompt, questions } }。'
      + '不传 limit 时返回完整题库（truncated 为 false），此时 data.bank 可以原样交给 edit_bank；'
      + '题数多时可用 offset / limit 分段读取，避免一次拿到过大的内容。',
    inputSchema: {
      type: 'object',
      properties: {
        id: BANK_ID_PARAM,
        offset: { type: 'integer', minimum: 0, description: '从第几题开始（从 0 数），默认 0' },
        limit: { type: 'integer', minimum: 1, maximum: 500, description: '最多取几题。省略 = 取全部' },
      },
      required: ['id'],
      additionalProperties: false,
    },
    auth: 'public',
    http: { method: 'GET', path: '/api/banks/{id}' },
    annotations: { readOnlyHint: true },
    run: async (args) => {
      const id = readString(args, 'id')
      const offset = readOptionalInt(args, 'offset', 0, Number.MAX_SAFE_INTEGER) ?? 0
      const limit = readOptionalInt(args, 'limit', 1, 500)
      const content = (await apiFetch(`/api/banks/${encodeURIComponent(id)}`, { auth: 'public' })) as { meta?: unknown; llm_prompt?: unknown; questions?: unknown[] }
      const questions = Array.isArray(content.questions) ? content.questions : []
      // 没传 limit 就原样返回整个题库；传了就只截一段
      const slice = limit === undefined ? questions : questions.slice(offset, offset + limit)
      const bank: Record<string, unknown> = { meta: content.meta, questions: slice }
      if (content.llm_prompt !== undefined) bank.llm_prompt = content.llm_prompt
      return { id, total: questions.length, offset: limit === undefined ? 0 : offset, truncated: limit !== undefined && offset + slice.length < questions.length, bank }
    },
  }),
  defineTool({
    name: 'validate_bank',
    summary: '校验一份题库 JSON 的结构，返回逐条中文错误（不保存）',
    description:
      '把一份题库 JSON 发来校验结构，不保存、不入库。返回 { ok, errors }：ok 为 true 时 errors 为空。'
      + '保存新题库或修改题库之前建议先调它预检。' + BANK_FORMAT_SHORT,
    inputSchema: {
      type: 'object',
      properties: { bank: BANK_PARAM },
      required: ['bank'],
      additionalProperties: false,
    },
    auth: 'public',
    http: { method: 'POST', path: '/api/local-bank/validate' },
    annotations: { readOnlyHint: true },
    run: (args) => {
      const bank = readObject(args, 'bank')
      return apiFetch('/api/local-bank/validate', { method: 'POST', body: { raw: JSON.stringify(bank) }, auth: 'public' })
    },
  }),
  defineTool({
    name: 'list_knowledge',
    summary: '列出知识点资料（PDF 与链接）',
    description: '列出知识点资料：每条含 id、科目、类型（pdf / link）、标题；链接带 url，PDF 带文件大小。不传 subject 就返回全部科目的。',
    inputSchema: {
      type: 'object',
      properties: { subject: { ...SUBJECT_PARAM, description: SUBJECT_PARAM.description + '。可选，省略 = 全部科目' } },
      additionalProperties: false,
    },
    auth: 'public',
    http: { method: 'GET', path: '/api/knowledge?subject={subject}' },
    annotations: { readOnlyHint: true },
    run: (args) => {
      const subject = typeof args.subject === 'string' && args.subject.trim() ? args.subject.trim() : ''
      return apiFetch(subject ? `/api/knowledge?subject=${encodeURIComponent(subject)}` : '/api/knowledge', { auth: 'public' })
    },
  }),
  defineTool({
    name: 'list_releases',
    summary: '列出已发布的版本（新→旧）',
    description: '列出全部已发布的版本，新的在前。每条含版本号、版本名、是否含网页版本（has_web）、更新日志、安装包文件名与大小、系统要求、发布时间。',
    auth: 'public',
    http: { method: 'GET', path: '/api/releases' },
    annotations: { readOnlyHint: true },
    run: () => apiFetch('/api/releases', { auth: 'public' }),
  }),

  // ===================== 二、要登录：只在后台页挂 =====================
  defineTool({
    name: 'save_bank',
    summary: '上传一个新题库（会覆盖同名文件）',
    description:
      '保存一份题库：先做结构校验，通过后写入文件并登记索引，返回新题库的 id。'
      + '文件名是「科目名_标题.json」，同名文件会被覆盖——修改已有题库请改用 edit_bank。' + BANK_FORMAT_SHORT,
    inputSchema: {
      type: 'object',
      properties: { mode: MODE_PARAM, subject: SUBJECT_PARAM, bank: BANK_PARAM },
      required: ['mode', 'subject', 'bank'],
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'POST', path: '/api/banks' },
    annotations: { consequentialHint: true },
    run: (args) => {
      const mode = readEnum(args, 'mode', ['quiz', 'recite'] as const)
      const subject = readString(args, 'subject')
      const bank = readObject(args, 'bank')
      return apiFetch('/api/banks', { method: 'POST', body: { mode, subject, bank } })
    },
  }),
  defineTool({
    name: 'edit_bank',
    summary: '整体替换一个已有题库的内容',
    description:
      '用一份完整的题库 JSON 覆盖指定题库（先校验结构）。做法：get_bank 不带 limit 取回完整内容 → 修改 → 把 data.bank 作为 bank 传回来。'
      + '是整体替换，不是局部修改。',
    inputSchema: {
      type: 'object',
      properties: { id: BANK_ID_PARAM, bank: BANK_PARAM },
      required: ['id', 'bank'],
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'PUT', path: '/api/banks/put/{id}' },
    annotations: { consequentialHint: true },
    run: (args) => {
      const id = readString(args, 'id')
      const bank = readObject(args, 'bank')
      return apiFetch(`/api/banks/put/${encodeURIComponent(id)}`, { method: 'PUT', body: { bank } })
    },
  }),
  defineTool({
    name: 'delete_bank',
    summary: '删除一个题库（连文件一起删，不可恢复）',
    description: '删除指定题库：索引行与 JSON 文件一并删除，不可恢复。调用前先用 list_banks / get_bank 确认 id，并向用户复述要删的是哪一份。',
    inputSchema: { type: 'object', properties: { id: BANK_ID_PARAM }, required: ['id'], additionalProperties: false },
    auth: 'admin',
    http: { method: 'DELETE', path: '/api/banks/delete/{id}' },
    annotations: { consequentialHint: true },
    run: (args) => apiFetch(`/api/banks/delete/${encodeURIComponent(readString(args, 'id'))}`, { method: 'DELETE' }),
  }),
  defineTool({
    name: 'resync_index',
    summary: '重新扫描 data/ 目录，让索引与实际文件一致',
    description:
      '同步索引：重新扫描题库文件，补建缺失的索引行、更新改动过的题数，并清除没有文件对应的失效行。'
      + '直接往服务器放过 / 删过 / 改过题库文件之后调它。返回 { added, updated, removed, errors } 四个列表。',
    auth: 'admin',
    http: { method: 'POST', path: '/api/banks/resync' },
    annotations: { consequentialHint: true },
    run: () => apiFetch('/api/banks/resync', { method: 'POST' }),
  }),
  defineTool({
    name: 'add_knowledge_link',
    summary: '添加一条知识点链接',
    description: '给某个科目添加一条知识点链接（如飞书文档、在线笔记）。url 必须以 http:// 或 https:// 开头。',
    inputSchema: {
      type: 'object',
      properties: {
        subject: SUBJECT_PARAM,
        title: { type: 'string', description: '链接标题，显示在知识点页' },
        url: { type: 'string', format: 'uri', description: '链接地址，必须以 http:// 或 https:// 开头' },
      },
      required: ['subject', 'title', 'url'],
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'POST', path: '/api/knowledge/link' },
    run: (args) => {
      const subject = readString(args, 'subject')
      const title = readString(args, 'title')
      const url = readString(args, 'url')
      return apiFetch('/api/knowledge/link', { method: 'POST', body: { subject, title, url } })
    },
  }),
  defineTool({
    name: 'edit_knowledge_link',
    summary: '修改一条知识点链接的标题或地址',
    description: '修改指定知识点链接的标题和 / 或地址，至少传一个。id 取自 list_knowledge。',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '知识点条目 id，形如 kn_xxxxxxxxxxxx，取自 list_knowledge' },
        title: { type: 'string', description: '新标题（可选）' },
        url: { type: 'string', format: 'uri', description: '新地址，必须以 http:// 或 https:// 开头（可选）' },
      },
      required: ['id'],
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'PUT', path: '/api/knowledge/link/{id}' },
    run: (args) => {
      const id = readString(args, 'id')
      const body: Record<string, string> = {}
      if (typeof args.title === 'string' && args.title.trim()) body.title = args.title.trim()
      if (typeof args.url === 'string' && args.url.trim()) body.url = args.url.trim()
      if (Object.keys(body).length === 0) throw new ToolError('INVALID_ARGUMENT', 'title 与 url 至少要传一个')
      return apiFetch(`/api/knowledge/link/${encodeURIComponent(id)}`, { method: 'PUT', body })
    },
  }),
  defineTool({
    name: 'delete_knowledge_link',
    summary: '删除一条知识点链接（不可恢复）',
    description: '删除指定知识点链接，不可恢复。id 取自 list_knowledge。',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: '知识点条目 id，形如 kn_xxxxxxxxxxxx，取自 list_knowledge' } },
      required: ['id'],
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'DELETE', path: '/api/knowledge/link/{id}' },
    annotations: { consequentialHint: true },
    run: (args) => apiFetch(`/api/knowledge/link/${encodeURIComponent(readString(args, 'id'))}`, { method: 'DELETE' }),
  }),
  defineTool({
    name: 'upload_knowledge_pdf',
    summary: '上传一个知识点 PDF',
    description:
      '上传一份 PDF 到某科目的知识点里。content_base64 是 PDF 文件的 base64 编码（不要带 data: 前缀），文件名必须以 .pdf 结尾，单个文件不超过 50MB；'
      + '大文件建议改用后台页面上传。同名文件会被覆盖。',
    inputSchema: {
      type: 'object',
      properties: {
        subject: SUBJECT_PARAM,
        filename: { type: 'string', description: '文件名，必须以 .pdf 结尾，如 电力法规课堂笔记.pdf' },
        content_base64: { type: 'string', description: 'PDF 文件内容的 base64 编码' },
      },
      required: ['subject', 'filename', 'content_base64'],
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'POST', path: '/api/knowledge/file' },
    run: (args) => {
      const subject = readString(args, 'subject')
      const filename = readString(args, 'filename')
      const base64 = readString(args, 'content_base64')
      if (!/\.pdf$/i.test(filename)) throw new ToolError('INVALID_ARGUMENT', 'filename 必须以 .pdf 结尾')
      // atob 解出来是二进制字符串，逐字节转成 Uint8Array 才能作为文件内容
      const binary = atob(base64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      if (bytes.length > 50 * 1024 * 1024) throw new ToolError('INVALID_ARGUMENT', 'PDF 超过 50MB 限制')
      const formData = new FormData()
      formData.append('subject', subject)
      formData.append('file', new File([bytes], filename, { type: 'application/pdf' }))
      return apiFetch('/api/knowledge/file', { method: 'POST', formData })
    },
  }),
  defineTool({
    name: 'delete_knowledge_pdf',
    summary: '删除一个知识点 PDF（连文件一起删，不可恢复）',
    description: '删除指定知识点 PDF：记录与文件一并删除，不可恢复。id 取自 list_knowledge（类型为 pdf 的条目）。',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: '知识点条目 id，形如 kn_xxxxxxxxxxxx，取自 list_knowledge' } },
      required: ['id'],
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'DELETE', path: '/api/knowledge/file/{id}' },
    annotations: { consequentialHint: true },
    run: (args) => apiFetch(`/api/knowledge/file/${encodeURIComponent(readString(args, 'id'))}`, { method: 'DELETE' }),
  }),
  defineTool({
    name: 'list_audit',
    summary: '查看审计日志（最近 200 条）',
    description: '查看后台操作的审计日志，新的在前，最多 200 条。可按管理员筛选（admin 传管理员 id，取自 list_admins）。审计只增不删，被删除的管理员他的记录仍在。',
    inputSchema: {
      type: 'object',
      properties: { admin: { type: 'string', description: '只看某个管理员的记录：管理员 id。可选，省略 = 全部' } },
      additionalProperties: false,
    },
    auth: 'admin',
    http: { method: 'GET', path: '/api/audit?admin={admin}' },
    annotations: { readOnlyHint: true },
    run: (args) => {
      const admin = typeof args.admin === 'string' && args.admin.trim() ? args.admin.trim() : ''
      return apiFetch(admin ? `/api/audit?admin=${encodeURIComponent(admin)}` : '/api/audit')
    },
  }),
  defineTool({
    name: 'list_keys',
    summary: '查看 AI 密钥（只有掩码）',
    description: '查看 AI 密钥列表：名称、掩码、权限范围、状态。普通管理员只看到自己创建的密钥，超级管理员看到全部并带「所属」管理员名。密钥明文只在生成时显示一次，这里看不到。',
    auth: 'admin',
    http: { method: 'GET', path: '/api/keys' },
    annotations: { readOnlyHint: true },
    run: () => apiFetch('/api/keys'),
  }),

  // ===================== 三、仅超级管理员：只在后台页挂 =====================
  defineTool({
    name: 'save_web_release',
    summary: '登记一个网页版本的发布（版本号 + 更新日志）',
    description:
      '发布网页版本：登记版本号（x.y.z 数字格式）、版本名与更新日志（Markdown）。发布后 /release 页的「当前网页版本」立即更新。'
      + '只登记版本信息，不带安装包——客户端安装包请在后台页面上传。注意：网站代码的实际部署仍需在服务器上完成，本工具不会部署。',
    inputSchema: {
      type: 'object',
      properties: {
        version: { type: 'string', description: '版本号，x.y.z 数字格式，如 0.3.0' },
        version_name: { type: 'string', description: '版本名（可选），如 削简' },
        notes_md: { type: 'string', description: '更新日志，Markdown（可选）' },
      },
      required: ['version'],
      additionalProperties: false,
    },
    auth: 'super',
    http: { method: 'POST', path: '/api/releases' },
    annotations: { consequentialHint: true },
    run: (args) => {
      const version = readString(args, 'version')
      if (!/^\d+\.\d+\.\d+$/.test(version)) throw new ToolError('INVALID_ARGUMENT', 'version 必须是 x.y.z 数字格式，如 0.3.0')
      const formData = new FormData()
      formData.append('version', version)
      formData.append('has_web', '1')
      if (typeof args.version_name === 'string') formData.append('version_name', args.version_name)
      if (typeof args.notes_md === 'string') formData.append('notes_md', args.notes_md)
      return apiFetch('/api/releases', { method: 'POST', formData })
    },
  }),
  defineTool({
    name: 'list_admins',
    summary: '列出管理员（姓名 / 角色 / 状态 / 最近登录）',
    description: '列出全部管理员：id、姓名、角色（super_admin 超级管理员 / admin 管理员）、状态（active 启用 / disabled 停用）、最近登录时间。用于 list_audit 的 admin 参数。',
    auth: 'super',
    http: { method: 'GET', path: '/api/admins' },
    annotations: { readOnlyHint: true },
    run: () => apiFetch('/api/admins'),
  }),
]

/** 全站每页都挂的公开工具 */
export const WEBMCP_PUBLIC_TOOLS: WebMcpToolDef[] = WEBMCP_TOOLS.filter(t => t.auth === 'public')

/** 只在后台页挂的工具（含仅超管可用的） */
export const WEBMCP_ADMIN_TOOLS: WebMcpToolDef[] = WEBMCP_TOOLS.filter(t => t.auth !== 'public')

/**
 * @description 机器可读清单用的工具列表：去掉执行函数，带上顺序号
 * @returns 与 WEBMCP_TOOLS 同顺序
 */
export function listWebMcpToolMeta(): WebMcpToolMeta[] {
  return WEBMCP_TOOLS.map((t, index) => {
    const meta: WebMcpToolMeta = { index, name: t.name, summary: t.summary, description: t.description, auth: t.auth, http: t.http }
    if (t.inputSchema) meta.inputSchema = t.inputSchema
    if (t.annotations) meta.annotations = t.annotations
    return meta
  })
}
