// @description 科目的种子数据与文件名识别：首次建库时灌进 subjects 表的 8 个科目 + 按题库文件名前缀找科目（关键字从表里读）
// @see ../quiz-v2-目录树.md
// 2026-12-28 起科目入库：科目可以在后台「题库管理 → 科目」里增删改，不再写死在代码里。这个文件只剩三件事：
//   1. 首次建库（subjects 表为空）时灌进去的种子 SUBJECT_SEEDS（见 db.ts 的 seedSubjects）
//   2. 同步索引 / 上传时按文件名前缀识别科目——关键字不再写死，从 subjects 表读（db 由调用方传入）
//   3. 新建 / 编辑科目时接口参数的校验规则
import type Database from 'better-sqlite3'

/** 种子科目（首次建库时灌进 subjects 表） */
export interface SubjectSeed {
  /** 科目唯一码，同时是路由参数（/quiz/dianqi）与知识点目录名（data/knowledge/dianqi/） */
  code: string
  /** 科目全名 */
  name: string
  /** 印章字（单字） */
  seal: string
  /** 排序，越小越靠前 */
  sort: number
  /** 文件名前缀关键字（任一命中即归此科目） */
  keywords: string[]
  /** 一句话简介（学习页科目卡展示） */
  desc: string
}

export const SUBJECT_SEEDS: SubjectSeed[] = [
  { code: 'dianqi', name: '发电厂电气部分', seal: '电', sort: 1, keywords: ['发电厂电气'], desc: '电气设备、主接线、短路计算、继电保护。' },
  { code: 'falv', name: '电力法律法规', seal: '法', sort: 2, keywords: ['电力法律', '电力法规'], desc: '电力法、供应与使用条例、设施保护。' },
  { code: 'xiandai', name: '线性代数', seal: '数', sort: 3, keywords: ['线性代数'], desc: '行列式、矩阵、向量组与特征值。' },
  // 只有知识点资料、暂无题库的科目：学习页的答题 / 背诵模式会因为没有题库自动把它隐藏
  { code: 'redian', name: '热电转换', seal: '热', sort: 4, keywords: ['热电'], desc: '热电转换资料与 AI 总结。' },
  { code: 'sixiu', name: '思想道德与法治', seal: '思', sort: 5, keywords: ['思想道德与法治'], desc: '理想信念、道德修养与法治素养。' },
  { code: 'wulianwang', name: '物联网', seal: '物', sort: 6, keywords: ['物联网'], desc: '物联网体系结构与行业知识点资料。' },
  { code: 'shengwuzhi', name: '生物质', seal: '生', sort: 7, keywords: ['生物质'], desc: '生物质能知识点与简答背诵。' },
  { code: 'dianlidianzi', name: '电力电子', seal: '力', sort: 8, keywords: ['电力电子'], desc: '电力电子器件与变换电路知识点。' },
]

/** 科目码规则：小写字母开头，后面跟小写字母或数字，共 1～32 位。它会出现在网址、题库 id（quiz:<code>:…）和知识点目录名里，所以限制字符集 */
export const SUBJECT_CODE_PATTERN = /^[a-z][a-z0-9]{0,31}$/

/** 各字段长度上限 */
export const SUBJECT_NAME_MAX = 30
export const SUBJECT_KEYWORD_MAX = 20
export const SUBJECT_INTRO_MAX = 100

/**
 * @description 解析 subjects.keywords 列（JSON 数组文本）。列为空或格式不对时按「没有关键字」处理，不抛错
 * @param text keywords 列的原始文本
 * @returns 关键字数组
 */
export function parseKeywords(text: string | null | undefined): string[] {
  if (!text) return []
  try {
    const parsed = JSON.parse(text)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((k): k is string => typeof k === 'string' && k !== '')
  } catch {
    return []
  }
}

/**
 * @description 按题库文件名推断所属科目 code：文件名以「科目名称」或该科目任一关键字开头，就归这个科目
 *              （按 sort 顺序逐个科目比对，先命中先得）。把科目名称也算作前缀，是因为后台「上传题库」会把文件名
 *              自动写成「科目名称_标题.json」，这样改名后已上传的文件仍能认出来
 * @param fileName 题库 JSON 文件名（不含目录）
 * @param db 已打开的 SQLite 连接（关键字从 subjects 表读）
 * @returns 命中的科目 code；无命中返回 null（同步时记入 errors，不会静默丢弃）
 */
export function matchSubjectByFileName(fileName: string, db: Database.Database): string | null {
  const rows = db.prepare('SELECT code, name, keywords FROM subjects ORDER BY sort, code').all() as
    Array<{ code: string; name: string; keywords: string | null }>
  for (const s of rows) {
    if (fileName.startsWith(s.name)) return s.code
    for (const kw of parseKeywords(s.keywords)) {
      if (fileName.startsWith(kw)) return s.code
    }
  }
  return null
}

/** 新建 / 编辑科目时校验通过的参数 */
export interface SubjectInput {
  /** 科目码；编辑时没有这一项（创建后不可改） */
  code?: string
  name: string
  seal: string
  keywords: string[]
  intro: string
  sort: number
}

/**
 * @description 校验新建 / 编辑科目的接口参数（前端拦一道，这里是最终一道）
 * @param body 请求体
 * @param withCode true = 新建（必须带科目码）；false = 编辑（忽略科目码）
 * @returns 校验通过的参数；不合格返回 Error 实例（message 可直接回给前端）
 */
export function parseSubjectInput(body: Record<string, unknown>, withCode: boolean): SubjectInput | Error {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) return new Error('科目名称不能为空')
  if (name.length > SUBJECT_NAME_MAX) return new Error(`科目名称最多 ${SUBJECT_NAME_MAX} 个字`)

  const seal = typeof body.seal === 'string' ? body.seal.trim() : ''
  // 印章字按字符数算，一个 emoji 也算一个字
  if (Array.from(seal).length !== 1) return new Error('印章字需是单个汉字')

  const sort = Number(body.sort ?? 0)
  if (!Number.isInteger(sort) || sort < 0 || sort > 9999) return new Error('排序需是 0～9999 的整数')

  const intro = typeof body.intro === 'string' ? body.intro.trim() : ''
  if (intro.length > SUBJECT_INTRO_MAX) return new Error(`简介最多 ${SUBJECT_INTRO_MAX} 个字`)

  // 关键字：接口收数组；去掉空白项、去重
  const rawKeywords = Array.isArray(body.keywords) ? body.keywords : []
  const keywords: string[] = []
  for (const k of rawKeywords) {
    const keyword = String(k).trim()
    if (!keyword || keywords.includes(keyword)) continue
    if (keyword.length > SUBJECT_KEYWORD_MAX) return new Error(`单个关键字最多 ${SUBJECT_KEYWORD_MAX} 个字`)
    keywords.push(keyword)
  }

  const input: SubjectInput = { name, seal, keywords, intro, sort }
  if (withCode) {
    const code = typeof body.code === 'string' ? body.code.trim() : ''
    if (!SUBJECT_CODE_PATTERN.test(code)) return new Error('科目码需为 1～32 位小写字母或数字，且以字母开头')
    input.code = code
  }
  return input
}
