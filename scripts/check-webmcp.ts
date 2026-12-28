// @description WebMCP 自检脚本（开发期用）：对着正在运行的站点，自动验证 WebMCP 的五个环节
// 用法（先在项目根目录启动站点，再在项目根目录执行）：
//   npm run check:webmcp                                   默认连 http://localhost:3111，用本地开发超管 admin / admin123 登录
//   BASE_URL=http://127.0.0.1:3000 ZJ_ADMIN=xxx ZJ_PASSWORD=yyy npm run check:webmcp
// 验证内容（任何一项失败，退出码为 1）：
//   ① 工具定义自检：名字合法且唯一、说明非空、schema 自洽、接口方法与路径齐全
//   ② 说明书核对：public/.well-known/webmcp.md「工具一览」里的工具名与定义完全一致（两边都不多不少）
//   ③ 挂载 / 卸载逻辑：用一个假的 document.modelContext 跑真实的挂载函数，核对
//      「没配置密钥只有公开工具 / 配了普通管理员的密钥多出管理工具 / 配了超管的密钥再多两个 / 密钥失效立即注销」
//      （2026-12-28 起管理类工具一律凭 AI 密钥，不再看登录态）
//   ④ 接口绑定：先验「没配密钥时管理工具被入口拦下」，再把一把临时读写密钥注入给工具，逐个真调。写操作只对临时数据做，结束即删
//      （一份临时题库、一条临时知识点链接、一个临时 PDF）；不可逆的删除都落在这些临时数据上
//   ⑤ 密钥鉴权与清单：临时生成只读、读写各一把 AI 密钥验证 Bearer 鉴权（结束即删），再核对 /.well-known 三个地址
// @see ../quiz-v2-目录树.md；工具定义在 shared/utils/webmcp-tools.ts
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3111').replace(/\/$/, '')
const ADMIN = process.env.ZJ_ADMIN ?? 'admin'
const PASSWORD = process.env.ZJ_PASSWORD ?? 'admin123'

const failures: string[] = []

/**
 * @description 记一项检查结果
 * @param ok 是否通过
 * @param label 这一项叫什么
 * @param detail 失败时附带的上下文
 */
function check(ok: boolean, label: string, detail?: unknown): void {
  if (ok) {
    console.log(`  通过  ${label}`)
    return
  }
  failures.push(label)
  const extra = detail === undefined ? '' : ' —— ' + JSON.stringify(detail).slice(0, 400)
  console.log(`  失败  ${label}${extra}`)
}

// ---------- 假的 document.modelContext ----------
// 记录每个已注册的工具和它的注册信号；信号被 abort 就视为已注销（真实浏览器也是这么做的）
type RegistryEntry = { def: any; signal?: AbortSignal }
const registry = new Map<string, RegistryEntry>()

/** 仍在注册状态的工具 */
function liveEntries(): RegistryEntry[] {
  return [...registry.values()].filter(e => !e.signal?.aborted)
}

/** 仍在注册状态的工具名（排过序，便于比较） */
function liveNames(): string[] {
  return liveEntries().map(e => e.def.name).sort()
}

const fakeModelContext = {
  registerTool(def: any, options?: { signal?: AbortSignal }) {
    if (registry.has(def.name) && !registry.get(def.name)?.signal?.aborted) throw new Error(`工具名重复：${def.name}`)
    registry.set(def.name, { def, signal: options?.signal })
    return Promise.resolve()
  },
  async getTools() {
    return liveEntries().map(e => ({ name: e.def.name, description: e.def.description, inputSchema: e.def.inputSchema, annotations: e.def.annotations }))
  },
  async executeTool(tool: any, args: any) {
    const entry = registry.get(tool.name)
    if (!entry || entry.signal?.aborted) throw new Error(`工具未注册：${tool.name}`)
    return entry.def.execute(args)
  },
  addEventListener() {},
  removeEventListener() {},
}

// 先加载 vue：它的运行时在加载那一刻探测 document，这时还没装假对象，正好按「非浏览器」初始化（本脚本不渲染任何 DOM，只用 effectScope / ref / nextTick）
const { effectScope, ref, nextTick } = await import('vue')
// VueUse 在模块加载时就读 window / document / navigator，所以必须在 import 挂载函数之前把假对象装到全局
;(globalThis as any).window = { document: { modelContext: fakeModelContext }, navigator: { userAgent: 'node' } }
;(globalThis as any).document = (globalThis as any).window.document
// 挂载函数在忘掉密钥时会清 localStorage；Node 里没有它，给一个假的
const fakeStorage = new Map<string, string>()
;(globalThis as any).localStorage = {
  getItem: (k: string) => fakeStorage.get(k) ?? null,
  setItem: (k: string, v: string) => { fakeStorage.set(k, v) },
  removeItem: (k: string) => { fakeStorage.delete(k) },
}
// 挂载函数里的 useWebMcpKey 用了 Nuxt 的 useState（本脚本不在 Nuxt 里跑）：给它一个假的，按 key 存 ref，行为与客户端的 useState 一致
const fakeStateStore = new Map<string, any>()
;(globalThis as any).useState = (key: string, init: () => unknown) => {
  if (!fakeStateStore.has(key)) fakeStateStore.set(key, ref(init()))
  return fakeStateStore.get(key)
}

const { useWebMcpTools } = await import('../app/composables/useWebMcp')
const { WEBMCP_TOOLS, WEBMCP_PUBLIC_TOOLS, WEBMCP_ADMIN_TOOLS, setWebMcpApiKeyProvider } = await import('../shared/utils/webmcp-tools')

// ---------- 让工具里的相对路径请求打到目标站点 ----------
// 不再给工具的请求塞登录 cookie：管理类工具只凭 AI 密钥（由 ③ 里注入的 provider 提供），这正是要验证的行为。
// 登录态只给脚本自己的 request() 用（生成临时密钥、吊销临时密钥）
const realFetch = globalThis.fetch
let cookie = ''
globalThis.fetch = (async (input: any, init?: any) => {
  return realFetch(new URL(String(input), BASE + '/'), init)
}) as typeof fetch

/** 直接执行某个工具（走定义里的 execute，等于真实浏览器里 executeTool 做的事） */
async function call(name: string, args: any): Promise<{ ok: boolean; data?: any; error?: any }> {
  const tool = WEBMCP_TOOLS.find(t => t.name === name)
  if (!tool) throw new Error(`没有这个工具：${name}`)
  const res = await tool.execute(args)
  return JSON.parse(res.content[0].text)
}

/** 带任意请求头发一个请求，返回状态码与解析后的响应体 */
async function request(path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
  const res = await realFetch(BASE + path, init)
  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  return { status: res.status, data, headers: res.headers }
}

console.log(`WebMCP 自检 —— 目标站点 ${BASE}`)

// ===================== 登录（后面的接口绑定与密钥测试都要用登录态） =====================
console.log('\n【⓪ 登录后台】')
const loginRes = await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: ADMIN, password: PASSWORD }) })
check(loginRes.status === 200, `以 ${ADMIN} 登录`, { status: loginRes.status, body: loginRes.data })
cookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0]
check(cookie.startsWith('zj_admin='), '拿到登录 cookie')
if (!cookie) {
  console.log('\n登录失败，后面的检查无法进行。')
  process.exit(1)
}

// ===================== ① 工具定义自检 =====================
console.log('\n【① 工具定义自检】')
const allNames = WEBMCP_TOOLS.map(t => t.name)
check(new Set(allNames).size === allNames.length, '工具名唯一')
for (const t of WEBMCP_TOOLS) {
  check(/^[A-Za-z0-9_.-]{1,128}$/.test(t.name), `${t.name}：名字合法（ASCII 字母 / 数字 / _ - .，1～128 位）`)
  check(t.description.trim().length > 0 && t.summary.trim().length > 0, `${t.name}：说明非空`)
  check(['public', 'admin', 'super'].includes(t.auth) && !!t.http?.method && typeof t.http?.path === 'string' && t.http.path.startsWith('/api/'), `${t.name}：身份与接口齐全`)
  if (t.inputSchema) {
    const props = Object.keys((t.inputSchema.properties as Record<string, unknown>) ?? {})
    const required = (t.inputSchema.required as string[]) ?? []
    check(t.inputSchema.type === 'object' && t.inputSchema.additionalProperties === false && required.every(r => props.includes(r)), `${t.name}：schema 自洽（必填参数都在 properties 里、不允许多余参数）`)
  }
}
check(WEBMCP_PUBLIC_TOOLS.length > 0 && WEBMCP_PUBLIC_TOOLS.every(t => t.auth === 'public' && t.annotations?.readOnlyHint === true), `公开工具共 ${WEBMCP_PUBLIC_TOOLS.length} 个，全部标了只读`)
check(WEBMCP_ADMIN_TOOLS.length + WEBMCP_PUBLIC_TOOLS.length === WEBMCP_TOOLS.length, `管理类工具 ${WEBMCP_ADMIN_TOOLS.length} 个 + 公开 ${WEBMCP_PUBLIC_TOOLS.length} 个 = 全部 ${WEBMCP_TOOLS.length} 个`)
const superNames = WEBMCP_ADMIN_TOOLS.filter(t => t.auth === 'super').map(t => t.name).sort()

// ===================== ② 说明书核对 =====================
console.log('\n【② 说明书核对】')
const guide = readFileSync(join(process.cwd(), 'public', '.well-known', 'webmcp.md'), 'utf8')
const guideMentioned = allNames.filter(n => guide.includes('`' + n + '`'))
check(guideMentioned.length === allNames.length, '说明书里每个工具都出现', allNames.filter(n => !guideMentioned.includes(n)))
// 反向：说明书「4. 工具一览」各表第一列里的名字，必须都是真实定义的工具
const overviewSection = guide.slice(guide.indexOf('## 4.'), guide.indexOf('## 5.'))
const listedNames = [...overviewSection.matchAll(/^\| `([a-z0-9_]+)` \|/gm)].map(m => m[1])
check(listedNames.length === allNames.length && listedNames.every(n => allNames.includes(n)), `「工具一览」列出 ${listedNames.length} 个，与定义一一对应`, listedNames.filter(n => !allNames.includes(n)))

// ===================== ③ 挂载 / 卸载逻辑 =====================
console.log('\n【③ 挂载 / 卸载逻辑（假的 document.modelContext）】')
const publicNames = WEBMCP_PUBLIC_TOOLS.map(t => t.name).sort()
const adminOnlyNames = WEBMCP_ADMIN_TOOLS.filter(t => t.auth === 'admin').map(t => t.name).sort()
const allSorted = allNames.slice().sort()

// 站点根组件：公开工具 + 管理类工具（后者看本浏览器配置了什么身份的密钥）
const siteScope = effectScope()
siteScope.run(() => useWebMcpTools())
/** 挂载函数里那份密钥状态（经上面的假 useState 创建）。{ key, name, role, error, checking } */
const keyState = fakeStateStore.get('webmcp-key')
// 工具发管理类请求时带哪把密钥：真实浏览器里由 useWebMcpTools 注入；脚本环境没有 import.meta.client，这里照它的写法补上
setWebMcpApiKeyProvider(() => keyState.value.key)

check(JSON.stringify(liveNames()) === JSON.stringify(publicNames), '根组件挂载后（没有配置密钥）：只有公开工具', liveNames())

// 配置一把普通管理员的密钥
keyState.value = { key: 'sk-fake-admin', name: '测试', role: 'admin', error: '', checking: false }
await nextTick()
check(JSON.stringify(liveNames()) === JSON.stringify([...publicNames, ...adminOnlyNames].sort()), '配置了普通管理员的密钥：多出管理工具，但没有超管工具', liveNames())

// 换成超级管理员的密钥
keyState.value = { key: 'sk-fake-super', name: '测试', role: 'super_admin', error: '', checking: false }
await nextTick()
check(JSON.stringify(liveNames()) === JSON.stringify(allSorted), '配置了超级管理员的密钥：全部工具都在', liveNames())

// 密钥失效（比如被吊销：下次验证后 role 变空、带上了错误原因）
keyState.value = { key: 'sk-fake-super', name: null, role: null, error: '已吊销', checking: false }
await nextTick()
check(JSON.stringify(liveNames()) === JSON.stringify(publicNames), '密钥失效：管理类工具立即全部注销', liveNames())

// 记住的密钥其实已被服务器吊销：管理工具被调用时拿到未授权，挂载层随即忘掉这把密钥、注销管理类工具
keyState.value = { key: 'sk-revoked-fake', name: '测试', role: 'super_admin', keyName: '自检' }
await nextTick()
const rejected = await fakeModelContext.executeTool((await fakeModelContext.getTools()).find((t: any) => t.name === 'list_audit'), {})
const rejectedPayload = JSON.parse(rejected.content[0].text)
check(rejected.isError === true && rejectedPayload.error?.code === 'UNAUTHORIZED' && keyState.value.key === null, '密钥已被吊销：调管理工具拿到 UNAUTHORIZED，随即忘掉本浏览器的密钥', rejectedPayload)
check(JSON.stringify(liveNames()) === JSON.stringify(publicNames), '忘掉密钥后：管理类工具全部注销', liveNames())

// 通过 modelContext 真调一个已注册的工具，确认注册进去的就是能用的执行函数
const viaApi = await fakeModelContext.executeTool((await fakeModelContext.getTools()).find((t: any) => t.name === 'list_releases'), {})
check(JSON.parse(viaApi.content[0].text).ok === true, '经 getTools → executeTool 调用已注册的 list_releases 成功')

siteScope.stop()
check(liveNames().length === 0, '根组件销毁：公开工具也全部注销', liveNames().length)

// ===================== ④ 接口绑定：逐个真调 =====================
console.log('\n【④ 接口绑定（管理类工具凭一把临时 AI 密钥，真调每个工具）】')
/** 本脚本生成的临时密钥 id。没有删除密钥的接口，⑤ 结束时直接删库里的这几行 */
const createdKeys: string[] = []
/**
 * @description 用登录态生成一把临时密钥
 * @param scopes webmcp:read 或 webmcp:rw
 * @returns 明文与 id
 */
async function createTempKey(scopes: string): Promise<{ key: string; id: string }> {
  const res = await request('/api/keys', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ name: `WebMCP 自检 ${scopes}`, scopes }) })
  createdKeys.push(res.data?.id)
  return { key: res.data?.key, id: res.data?.id }
}
/** 带密钥发请求（不带登录 cookie） */
async function withKey(key: string, path: string, init: { method?: string; body?: string } = {}) {
  return request(path, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } })
}
const readKey = await createTempKey('webmcp:read')
const rwKey = await createTempKey('webmcp:rw')
check(!!readKey.key && !!rwKey.key, '生成只读、读写两把临时密钥')

// 还没给工具配置密钥：管理类工具在发请求之前就被入口拦下（此时脚本手里其实有登录 cookie，但工具不带它）
keyState.value = { key: null, name: null, role: null, error: '', checking: false }
const noKey = await call('list_audit', {})
check(noKey.ok === false && noKey.error?.code === 'UNAUTHORIZED' && String(noKey.error?.message).includes('还没有配置 AI 密钥'), '没配置密钥时调管理类工具：入口直接拦下（UNAUTHORIZED），根本不发请求', noKey)

// ---- 公开只读 ----
const subjects = await call('list_subjects', {})
check(subjects.ok && Array.isArray(subjects.data) && subjects.data.length > 0, 'list_subjects', subjects)
const banks = await call('list_banks', { subject: 'xiandai', mode: 'quiz' })
check(banks.ok && banks.data.length > 0 && typeof banks.data[0].id === 'string', 'list_banks', banks)
const firstBankId = banks.data?.[0]?.id
const part = await call('get_bank', { id: firstBankId, limit: 3 })
check(part.ok && part.data.truncated === true && part.data.bank.questions.length === 3, 'get_bank（limit 分段）', part)
const full = await call('get_bank', { id: firstBankId })
check(full.ok && full.data.truncated === false && full.data.bank.questions.length === full.data.total && full.data.total > 3, 'get_bank（完整）', full.error ?? null)
const validBank = full.data?.bank
const validated = await call('validate_bank', { bank: validBank })
check(validated.ok && validated.data.ok === true, 'validate_bank（现有题库通过）', validated)
const invalid = await call('validate_bank', { bank: { meta: {}, questions: [] } })
check(invalid.ok && invalid.data.ok === false && invalid.data.errors.length > 0, 'validate_bank（空题库报出错误列表）', invalid)
const knowledge = await call('list_knowledge', { subject: 'falv' })
check(knowledge.ok && knowledge.data.length > 0, 'list_knowledge', knowledge)
const releases = await call('list_releases', {})
check(releases.ok && Array.isArray(releases.data), 'list_releases', releases)

// ---- 管理类：先配只读密钥 ——
keyState.value = { key: readKey.key, name: ADMIN, role: 'super_admin', error: '', checking: false }
const readOnlyAudit = await call('list_audit', {})
check(readOnlyAudit.ok && Array.isArray(readOnlyAudit.data), '只读密钥：只读的管理工具可用（list_audit）', readOnlyAudit)
const readOnlyWrite = await call('add_knowledge_link', { subject: 'xiandai', title: 'x', url: 'https://example.com' })
check(readOnlyWrite.ok === false && readOnlyWrite.error?.code === 'FORBIDDEN', '只读密钥调写工具：FORBIDDEN（后端 403，没有写入）', readOnlyWrite)

// ---- 换成读写密钥（创建者是超管），后面逐个真调 ----
keyState.value = { key: rwKey.key, name: ADMIN, role: 'super_admin', error: '', checking: false }

// ---- 管理类：只读 ----
const audit = await call('list_audit', {})
check(audit.ok && Array.isArray(audit.data), 'list_audit', audit)
const keys = await call('list_keys', {})
check(keys.ok && Array.isArray(keys.data), 'list_keys', keys)
const admins = await call('list_admins', {})
check(admins.ok && Array.isArray(admins.data) && admins.data.length > 0, 'list_admins', admins)

// ---- 管理类：题库 增 → 查 → 改 → 删 ----
const tempBank = {
  meta: { title: 'WebMCP自检临时题库', source: 'check-webmcp', note: '自检用，脚本结束前会删除' },
  questions: [
    { type: 'single', title: '自检题：1 + 1 = ?', options: [{ key: 'A', text: '1' }, { key: 'B', text: '2' }], answer: 'B', analysis: '略' },
    { type: 'gap', title: '自检题：水分子式__', answer: ['H2O'] },
  ],
}
const saved = await call('save_bank', { mode: 'quiz', subject: 'xiandai', bank: tempBank })
check(saved.ok && typeof saved.data?.id === 'string', 'save_bank（上传临时题库）', saved)
const tempBankId = saved.data?.id
const afterSave = await call('get_bank', { id: tempBankId })
check(afterSave.ok && afterSave.data.total === 2, 'save_bank 之后 get_bank 能读到 2 道题', afterSave)
// 这一步是凭密钥做的：审计里应记在「某某的AI助手」名下
const auditByKey = await call('list_audit', {})
check(auditByKey.ok && auditByKey.data.some((a: any) => a.admin_name === `${ADMIN}的AI助手` && a.action === 'upload_bank' && a.via === 'key'), '凭密钥做的操作，审计里记为「' + ADMIN + '的AI助手」', auditByKey.data?.[0])
const editedBank = { ...(afterSave.data?.bank ?? {}), meta: { title: 'WebMCP自检临时题库', note: '已修改' } }
const edited = await call('edit_bank', { id: tempBankId, bank: editedBank })
check(edited.ok, 'edit_bank（修改临时题库）', edited)
const afterEdit = await call('get_bank', { id: tempBankId })
check(afterEdit.ok && afterEdit.data.bank.meta.note === '已修改', 'edit_bank 之后内容已变', afterEdit)
const deletedBank = await call('delete_bank', { id: tempBankId })
check(deletedBank.ok, 'delete_bank（删除临时题库）', deletedBank)
const banksAfter = await call('list_banks', { subject: 'xiandai', mode: 'quiz' })
check(banksAfter.ok && !banksAfter.data.some((b: any) => b.id === tempBankId), 'delete_bank 之后 list_banks 里没有了')
const resync = await call('resync_index', {})
check(resync.ok && Array.isArray(resync.data?.added) && Array.isArray(resync.data?.removed), 'resync_index（返回同步报告）', resync)

// ---- 管理类：知识点 链接 增 → 改 → 删；PDF 传 → 删 ----
const linkAdded = await call('add_knowledge_link', { subject: 'xiandai', title: 'WebMCP 自检临时链接', url: 'https://example.com/webmcp-check' })
check(linkAdded.ok && typeof linkAdded.data?.id === 'string', 'add_knowledge_link', linkAdded)
const tempLinkId = linkAdded.data?.id
const linkEdited = await call('edit_knowledge_link', { id: tempLinkId, title: 'WebMCP 自检临时链接（已改）' })
check(linkEdited.ok, 'edit_knowledge_link', linkEdited)
const knowledgeAfter = await call('list_knowledge', { subject: 'xiandai' })
check(knowledgeAfter.ok && knowledgeAfter.data.some((k: any) => k.id === tempLinkId && k.title === 'WebMCP 自检临时链接（已改）'), 'edit_knowledge_link 之后 list_knowledge 看到新标题')
const linkDeleted = await call('delete_knowledge_link', { id: tempLinkId })
check(linkDeleted.ok, 'delete_knowledge_link', linkDeleted)
// 一个最小的合法 PDF（只验扩展名与大小，不解析内容）
const pdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n').toString('base64')
const pdfUploaded = await call('upload_knowledge_pdf', { subject: 'xiandai', filename: 'WebMCP自检临时文件.pdf', content_base64: pdfBase64 })
check(pdfUploaded.ok && typeof pdfUploaded.data?.id === 'string', 'upload_knowledge_pdf', pdfUploaded)
const tempPdfId = pdfUploaded.data?.id
const pdfDeleted = await call('delete_knowledge_pdf', { id: tempPdfId })
check(pdfDeleted.ok, 'delete_knowledge_pdf', pdfDeleted)

// ---- 超管 ----
const badVersion = await call('save_web_release', { version: 'abc' })
check(badVersion.ok === false && badVersion.error?.code === 'INVALID_ARGUMENT', 'save_web_release（版本号不合法被入口拦下，未写入）', badVersion)

// ---- 每个工具的参数错误分支：都应返回 INVALID_ARGUMENT + isError，不发请求 ----
console.log('  —— 参数错误分支 ——')
for (const t of WEBMCP_TOOLS) {
  const requiredParams = ((t.inputSchema?.required as string[]) ?? [])
  if (requiredParams.length === 0) continue
  const res = await t.execute({})
  const payload = JSON.parse(res.content[0].text)
  check(res.isError === true && payload.ok === false && payload.error?.code === 'INVALID_ARGUMENT', `${t.name}：缺必填参数时返回 INVALID_ARGUMENT`, payload)
}

// ===================== ⑤ 密钥鉴权与 /.well-known =====================
console.log('\n【⑤ AI 密钥鉴权 + /.well-known】')
// 只读、读写两把临时密钥与 withKey() 已在 ④ 里生成 / 定义，这里接着用

const meByKey = await withKey(rwKey.key, '/api/admin/me')
check(meByKey.status === 200 && meByKey.data?.name === ADMIN, '带密钥 GET /api/admin/me：以密钥创建者身份生效', meByKey)
check((await withKey(readKey.key, '/api/keys')).status === 200, '只读密钥可以 GET')
const readWriteAttempt = await withKey(readKey.key, '/api/knowledge/link', { method: 'POST', body: JSON.stringify({ subject: 'xiandai', title: 'x', url: 'https://example.com' }) })
check(readWriteAttempt.status === 403, '只读密钥发写请求：403', readWriteAttempt)
const rwCreated = await withKey(rwKey.key, '/api/knowledge/link', { method: 'POST', body: JSON.stringify({ subject: 'xiandai', title: 'WebMCP 自检临时链接（密钥）', url: 'https://example.com/webmcp-check-key' }) })
check(rwCreated.status === 200 && typeof rwCreated.data?.id === 'string', '读写密钥发写请求：200', rwCreated)
if (rwCreated.data?.id) {
  const rwDeleted = await withKey(rwKey.key, `/api/knowledge/link/${encodeURIComponent(rwCreated.data.id)}`, { method: 'DELETE' })
  check(rwDeleted.status === 200, '读写密钥删除刚才那条临时链接', rwDeleted)
}
check((await withKey(rwKey.key, '/api/admins')).status === 200, '超级管理员的密钥可以 GET /api/admins')
check((await withKey(rwKey.key, '/api/keys', { method: 'POST', body: JSON.stringify({ name: 'x', scopes: 'webmcp:rw' }) })).status === 401, '用密钥再生成密钥：401（只认登录会话）')
check((await withKey(rwKey.key, `/api/keys/${readKey.id}`, { method: 'PUT', body: JSON.stringify({ status: 'revoked' }) })).status === 401, '用密钥吊销别的密钥：401（只认登录会话）')
// 注意不能用 /api/admin/me 测：它对任何「没有可用身份」的请求都回 204（前端拿 undefined 当未登录）
check((await withKey('sk-not-a-real-key', '/api/keys')).status === 401, '无效密钥：401')
// 吊销只读密钥后应立即失效
await request(`/api/keys/${readKey.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ status: 'revoked' }) })
check((await withKey(readKey.key, '/api/keys')).status === 401, '吊销后的密钥：401')

// 清掉两把临时密钥（没有删除密钥的接口，直接删索引库里自己刚建的两行）
try {
  const db = new Database(join(process.cwd(), 'data', 'index.db'), { timeout: 5000 })
  const removed = db.prepare(`DELETE FROM ai_keys WHERE id IN (${createdKeys.map(() => '?').join(',')}) AND name LIKE 'WebMCP 自检%'`).run(...createdKeys)
  db.close()
  check(removed.changes === createdKeys.length, `清掉 ${removed.changes} 把临时密钥`)
} catch (e) {
  check(false, '清掉临时密钥', String(e))
}

// /.well-known 三个地址
const manifest = await request('/.well-known/webmcp')
check(manifest.status === 200 && Array.isArray(manifest.data?.tools), 'GET /.well-known/webmcp 返回 JSON 清单', { status: manifest.status })
const manifestJson = await request('/.well-known/webmcp.json')
check(manifestJson.status === 200 && JSON.stringify(manifestJson.data) === JSON.stringify(manifest.data), 'GET /.well-known/webmcp.json 与上一项内容相同')
const manifestNames = (manifest.data?.tools ?? []).map((t: any) => t.name)
check(JSON.stringify(manifestNames) === JSON.stringify(allNames), '清单里的工具名、顺序与定义完全一致', manifestNames)
check(manifest.data?.tools?.every((t: any) => t.inputSchema === undefined || typeof t.inputSchema === 'object') && manifest.data.tools.every((t: any) => !('execute' in t)), '清单不含执行函数')
const guideRes = await request('/.well-known/webmcp.md')
check(guideRes.status === 200 && typeof guideRes.data === 'string' && guideRes.data.startsWith('# 竹简学习台'), 'GET /.well-known/webmcp.md 返回说明书', { status: guideRes.status })

await request('/api/admin/logout', { method: 'POST', headers: { cookie } })

// ===================== 汇总 =====================
console.log(`\n${failures.length === 0 ? '全部通过' : `有 ${failures.length} 项未通过：`}`)
for (const f of failures) console.log(`  - ${f}`)
process.exit(failures.length === 0 ? 0 : 1)
