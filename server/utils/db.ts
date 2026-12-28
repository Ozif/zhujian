// @description SQLite 索引层：连接单例 + 建表 DDL + 种子科目 + 列表查询 + 科目表的增删改（列表接口全部 0 文件 IO）
// @see ../quiz-v2-目录树.md；核心决策：SQLite 只做索引，题库 JSON 正文才是唯一真源，本文件绝不读题库正文
// 设计约束：db 由调用方传入或由此处取单例，scripts/migrate.ts 与 Nitro 共用同一份 DDL
import Database from 'better-sqlite3'
import { join } from 'node:path'
import { SUBJECT_SEEDS, parseKeywords, type SubjectInput } from './subjects'

/**
 * @description 全部建表语句。知识点的 PDF 与链接归一进 knowledge_items 表；releases 在旧站字段基础上加了 Windows 包（exe_*）与「是否含网页版本」（has_web），
 *              并保留旧站的 APP 版本号与热更新包（app_version_code / ota_*）：已发布的手机 APP 靠这两样检查更新
 */
export const DDL = `
CREATE TABLE IF NOT EXISTS subjects(
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  seal TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  keywords TEXT,
  intro TEXT,
  created_by TEXT REFERENCES admins(id),
  created_at INTEGER,
  updated_at INTEGER);

CREATE TABLE IF NOT EXISTS banks(
  id TEXT PRIMARY KEY,
  subject_code TEXT NOT NULL REFERENCES subjects(code),
  mode TEXT NOT NULL CHECK(mode IN ('quiz','recite')),
  title TEXT NOT NULL,
  source TEXT,
  note TEXT,
  question_count INTEGER NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_mtime INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  uploaded_by TEXT REFERENCES admins(id));
CREATE INDEX IF NOT EXISTS idx_banks_subject ON banks(subject_code, mode, updated_at);
CREATE INDEX IF NOT EXISTS idx_banks_title ON banks(title);

CREATE TABLE IF NOT EXISTS knowledge_items(
  id TEXT PRIMARY KEY,
  subject_code TEXT NOT NULL REFERENCES subjects(code),
  kind TEXT NOT NULL CHECK(kind IN ('pdf','link')),
  title TEXT NOT NULL,
  file_path TEXT,
  url TEXT,
  size_bytes INTEGER,
  created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_knowledge_subject ON knowledge_items(subject_code, kind, created_at);

CREATE TABLE IF NOT EXISTS admins(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('super_admin','admin')),
  status TEXT NOT NULL DEFAULT 'active',
  password_hash TEXT NOT NULL,
  last_login_at INTEGER);

CREATE TABLE IF NOT EXISTS ai_keys(
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES admins(id),
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  key_preview TEXT NOT NULL,
  scopes TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS audit_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id TEXT NOT NULL REFERENCES admins(id),
  action TEXT NOT NULL,
  target TEXT,
  ip TEXT,
  via TEXT,
  created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_audit_admin ON audit_logs(admin_id, created_at);

CREATE TABLE IF NOT EXISTS releases(
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  version_name TEXT,
  notes_md TEXT,
  apk_file TEXT,
  apk_sha256 TEXT,
  apk_size INTEGER,
  exe_file TEXT,
  exe_sha256 TEXT,
  exe_size INTEGER,
  app_version_code INTEGER,
  ota_file TEXT,
  ota_sha256 TEXT,
  ota_size INTEGER,
  ota_min_apk_code INTEGER,
  has_web INTEGER NOT NULL DEFAULT 0,
  requirements TEXT,
  published_by TEXT REFERENCES admins(id),
  published_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS notices(
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL);
`

let _db: Database.Database | null = null

/**
 * @description 在给定连接上建表 + 给已有的表补新列 + 灌种子科目（migrate 脚本与 getDb 共用，保证两处 schema 一致）
 * @param db 已打开的 SQLite 连接
 */
export function initSchema(db: Database.Database): void {
  db.exec(DDL)
  migrateColumns(db)
  seedSubjects(db)
}

/**
 * @description 灌种子科目。种子只在 subjects 表为空（首次建库）时整批灌进去；之后科目归后台管理，管理员删掉的科目不会再回来。
 *              科目入库之前建的老库：表里已有这 8 行、但没有关键字和简介——只补这两列，不新增行
 * @param db 已打开的 SQLite 连接
 */
function seedSubjects(db: Database.Database): void {
  const count = (db.prepare('SELECT COUNT(*) AS n FROM subjects').get() as { n: number }).n
  const now = Date.now()
  if (count === 0) {
    const insert = db.prepare(`
      INSERT INTO subjects(code, name, seal, sort, keywords, intro, created_by, created_at, updated_at)
      VALUES(?,?,?,?,?,?,NULL,?,?)
    `)
    for (const s of SUBJECT_SEEDS) insert.run(s.code, s.name, s.seal, s.sort, JSON.stringify(s.keywords), s.desc, now, now)
    return
  }
  // 老库补列：keywords 还为空的行就是种子科目（后台新建的科目一定带 keywords，哪怕是空数组）
  const backfill = db.prepare('UPDATE subjects SET keywords = ?, intro = ?, created_at = ?, updated_at = ? WHERE code = ? AND keywords IS NULL')
  for (const s of SUBJECT_SEEDS) backfill.run(JSON.stringify(s.keywords), s.desc, now, now, s.code)
}

/**
 * 已有的表补列。`CREATE TABLE IF NOT EXISTS` 对已经建好的表不起作用——以后给老表加列，
 * 除了改上面的 DDL（给新库用），还要在这里加一条「缺了才补」（给已经建了库的部署用，可反复执行）。
 * 每项：表名、列名、完整的列定义
 */
const COLUMN_MIGRATIONS: Array<{ table: string; column: string; definition: string }> = [
  // 2026-12-28：科目入库。keywords 是 JSON 数组文本（文件名前缀关键字），intro 是一句话简介，
  // created_by 是创建它的管理员（为空 = 首次建库带的种子科目）。老库的这几列由 seedSubjects 补内容
  { table: 'subjects', column: 'keywords', definition: 'keywords TEXT' },
  { table: 'subjects', column: 'intro', definition: 'intro TEXT' },
  { table: 'subjects', column: 'created_by', definition: 'created_by TEXT REFERENCES admins(id)' },
  { table: 'subjects', column: 'created_at', definition: 'created_at INTEGER' },
  { table: 'subjects', column: 'updated_at', definition: 'updated_at INTEGER' },
  // 2026-12-28：题库是哪位管理员经后台上传的（用户要求题库列表显示上传人）。直接放文件再同步索引的题库没有这一项，为空
  { table: 'banks', column: 'uploaded_by', definition: 'uploaded_by TEXT REFERENCES admins(id)' },
  // 2026-12-28：这条发布是否包含网页版本（1 是 / 0 否）。发布不一定带安装包，网页版本只记版本号与更新日志
  { table: 'releases', column: 'has_web', definition: 'has_web INTEGER NOT NULL DEFAULT 0' },
  // 2026-12-28：APP 的整数版本号（打包时 manifest.json 里的 versionCode）。手机 APP 拿它和自己比较，判断有没有新版本；
  // 只发网页版本或 Windows 版本时为空
  { table: 'releases', column: 'app_version_code', definition: 'app_version_code INTEGER' },
  // 2026-12-28：APP 的热更新包（.wgt）。不改原生配置的小版本不用重装 apk，APP 启动时自己下载安装。
  // 热更新包属于哪一版 = 上面的 app_version_code（与旧站一致，不单独存）
  { table: 'releases', column: 'ota_file', definition: 'ota_file TEXT' },
  { table: 'releases', column: 'ota_sha256', definition: 'ota_sha256 TEXT' },
  { table: 'releases', column: 'ota_size', definition: 'ota_size INTEGER' },
  // 2026-12-28：这个热更新包最低能装在哪个 APP 版本号上。不填 = 只给本版本的 apk 用；填小一点，老 apk 也能吃到这次热更新
  { table: 'releases', column: 'ota_min_apk_code', definition: 'ota_min_apk_code INTEGER' },
  // 2026-12-28：这条审计记录是用什么身份做的：key = 管理员的 AI 助手凭 AI 密钥，session = 本人在浏览器里登录操作。
  // 为空按 session 理解（这列之前没有，老记录都是本人操作）
  { table: 'audit_logs', column: 'via', definition: 'via TEXT' },
]

/**
 * @description 按 COLUMN_MIGRATIONS 逐条检查并补列，幂等
 * @param db 已打开的 SQLite 连接
 */
function migrateColumns(db: Database.Database): void {
  for (const m of COLUMN_MIGRATIONS) {
    const columns = db.prepare(`PRAGMA table_info(${m.table})`).all() as Array<{ name: string }>
    if (columns.some(c => c.name === m.column)) continue
    db.exec(`ALTER TABLE ${m.table} ADD COLUMN ${m.definition}`)
  }
}

/**
 * @description 获取全局唯一 SQLite 连接（Nitro 运行时用；首次调用时建表）
 * @returns better-sqlite3 Database 实例
 */
export function getDb(): Database.Database {
  if (_db) return _db
  _db = new Database(join(process.cwd(), 'data', 'index.db'))
  _db.pragma('journal_mode = WAL')
  initSchema(_db)
  return _db
}

/** 科目行（学习页用：含各 mode 的题库数与题目数、简介）。不含创建人、关键字这些管理字段——公开接口 /api/subjects 用的就是它 */
export interface SubjectRow {
  code: string
  name: string
  seal: string
  sort: number
  /** 一句话简介（学习页科目卡展示） */
  desc: string
  counts: Record<string, { bank_count: number; question_count: number }>
}

/** 科目管理行（后台「科目」页签用）：在 SubjectRow 基础上多出关键字、创建人与时间 */
export interface SubjectAdminRow extends SubjectRow {
  /** 文件名前缀关键字 */
  keywords: string[]
  /** 创建人（管理员 id）；null = 首次建库时带的种子科目 */
  created_by: string | null
  /** 创建人姓名；种子科目为 null（前端显示「系统」） */
  creator_name: string | null
  /** 毫秒时间戳；老库补列前建的种子科目在补列时记下时间 */
  created_at: number | null
  updated_at: number | null
}

/** subjects 表的原始行（列名与表一致，intro 即对外字段 desc） */
interface SubjectTableRow {
  code: string
  name: string
  seal: string
  sort: number
  keywords: string | null
  intro: string | null
  created_by: string | null
  created_at: number | null
  updated_at: number | null
}

/**
 * @description 一次查出每个科目各 mode 的题库数 / 题目数（学习页科目卡与后台科目表格共用）
 * @param db 已打开的 SQLite 连接
 * @returns Map：科目 code → counts（键为 quiz / recite / knowledge；知识点的 question_count 固定为 0）
 */
function subjectCountsByCode(db: Database.Database): Map<string, SubjectRow['counts']> {
  const result = new Map<string, SubjectRow['counts']>()
  const add = (code: string, mode: string, bankCount: number, questionCount: number) => {
    const counts = result.get(code) ?? {}
    counts[mode] = { bank_count: bankCount, question_count: questionCount }
    result.set(code, counts)
  }
  const bankCounts = db.prepare(`
    SELECT subject_code, mode, COUNT(id) AS bank_count, COALESCE(SUM(question_count), 0) AS question_count
    FROM banks GROUP BY subject_code, mode
  `).all() as Array<{ subject_code: string; mode: string; bank_count: number; question_count: number }>
  for (const c of bankCounts) add(c.subject_code, c.mode, c.bank_count, c.question_count)
  const knCounts = db.prepare(`
    SELECT subject_code, COUNT(id) AS bank_count FROM knowledge_items GROUP BY subject_code
  `).all() as Array<{ subject_code: string; bank_count: number }>
  for (const k of knCounts) add(k.subject_code, 'knowledge', k.bank_count, 0)
  return result
}

/**
 * @description 科目列表 + 各 mode 的题库数/题目总数（学习页科目卡，公开）
 * @returns 按 sort 排序的科目数组；counts 的键为 quiz / recite / knowledge
 */
export function listSubjectsWithCounts(): SubjectRow[] {
  const db = getDb()
  const rows = db.prepare('SELECT code, name, seal, sort, intro FROM subjects ORDER BY sort, code').all() as
    Array<Pick<SubjectTableRow, 'code' | 'name' | 'seal' | 'sort' | 'intro'>>
  const counts = subjectCountsByCode(db)
  return rows.map(s => ({ code: s.code, name: s.name, seal: s.seal, sort: s.sort, desc: s.intro ?? '', counts: counts.get(s.code) ?? {} }))
}

/**
 * @description 科目管理列表（后台「科目」页签）：全部科目 + 创建人姓名 + 各 mode 题库数
 * @returns 按 sort 排序；创建人已删除的仍显示原姓名（admins 是软删除，行还在）
 */
export function listSubjectsForAdmin(): SubjectAdminRow[] {
  const db = getDb()
  const rows = db.prepare(`
    SELECT s.code, s.name, s.seal, s.sort, s.keywords, s.intro, s.created_by, a.name AS creator_name, s.created_at, s.updated_at
    FROM subjects s LEFT JOIN admins a ON a.id = s.created_by
    ORDER BY s.sort, s.code
  `).all() as Array<SubjectTableRow & { creator_name: string | null }>
  const counts = subjectCountsByCode(db)
  return rows.map(s => ({
    code: s.code, name: s.name, seal: s.seal, sort: s.sort, desc: s.intro ?? '', counts: counts.get(s.code) ?? {},
    keywords: parseKeywords(s.keywords), created_by: s.created_by, creator_name: s.creator_name, created_at: s.created_at, updated_at: s.updated_at,
  }))
}

/**
 * @description 取单个科目的管理行
 * @param code 科目 code
 * @returns 科目行；不存在返回 undefined
 */
export function getSubjectForAdmin(code: string): SubjectAdminRow | undefined {
  return listSubjectsForAdmin().find(s => s.code === code)
}

/**
 * @description 新建科目
 * @param code 科目码（已校验过格式与唯一性由本函数再查一次）
 * @param input 已校验的科目参数（见 subjects.ts 的 parseSubjectInput）
 * @param createdBy 创建它的管理员 id
 * @returns 新建的那一行；科目码已被占用返回 Error 实例
 */
export function createSubject(code: string, input: SubjectInput, createdBy: string): SubjectAdminRow | Error {
  const db = getDb()
  if (db.prepare('SELECT 1 FROM subjects WHERE code = ?').get(code)) return new Error('科目码已存在')
  const now = Date.now()
  db.prepare(`
    INSERT INTO subjects(code, name, seal, sort, keywords, intro, created_by, created_at, updated_at)
    VALUES(?,?,?,?,?,?,?,?,?)
  `).run(code, input.name, input.seal, input.sort, JSON.stringify(input.keywords), input.intro, createdBy, now, now)
  return getSubjectForAdmin(code)!
}

/**
 * @description 编辑科目（名称 / 印章字 / 关键字 / 简介 / 排序）。科目码不改：它被题库 id 和知识点目录引用，改了会对不上
 * @param code 科目 code
 * @param input 已校验的科目参数
 * @returns 改完的那一行；科目不存在返回 Error 实例
 */
export function updateSubject(code: string, input: SubjectInput): SubjectAdminRow | Error {
  const db = getDb()
  if (!db.prepare('SELECT 1 FROM subjects WHERE code = ?').get(code)) return new Error('科目不存在')
  db.prepare('UPDATE subjects SET name = ?, seal = ?, sort = ?, keywords = ?, intro = ?, updated_at = ? WHERE code = ?')
    .run(input.name, input.seal, input.sort, JSON.stringify(input.keywords), input.intro, Date.now(), code)
  return getSubjectForAdmin(code)!
}

/** deleteSubjectCascade 的返回：被删掉的索引行（调用方据此删对应的文件） */
export interface SubjectCascadeResult {
  /** 被删掉的题库索引行（含 file_path） */
  banks: BankMeta[]
  /** 被删掉的知识点行（PDF 带 file_path，链接没有） */
  knowledge: KnowledgeRow[]
}

/**
 * @description 删除科目，并连同它名下的题库索引、知识点记录一起删（用户要求：删科目时科目下的题库一并删除，不可逆）。
 *              三张表的行在同一个事务里删；题库 JSON 与 PDF 文件本身由调用方（接口层）拿到返回值后接着删
 * @param code 科目 code
 * @returns 被删掉的各行；科目不存在返回 Error 实例
 */
export function deleteSubjectCascade(code: string): SubjectCascadeResult | Error {
  const db = getDb()
  if (!db.prepare('SELECT 1 FROM subjects WHERE code = ?').get(code)) return new Error('科目不存在')
  const banks = db.prepare('SELECT * FROM banks WHERE subject_code = ?').all(code) as BankMeta[]
  const knowledge = db.prepare('SELECT * FROM knowledge_items WHERE subject_code = ?').all(code) as KnowledgeRow[]
  db.transaction(() => {
    db.prepare('DELETE FROM banks WHERE subject_code = ?').run(code)
    db.prepare('DELETE FROM knowledge_items WHERE subject_code = ?').run(code)
    db.prepare('DELETE FROM subjects WHERE code = ?').run(code)
  })()
  return { banks, knowledge }
}

/** releases 表的一行（一条发布记录）。三个文件名各自存在 data/release/{apk|exe|ota}/ 下，下载统一走 /api/releases/download/ */
export interface ReleaseRow {
  id: string
  /** 版本号，x.y.z */
  version: string
  version_name: string | null
  notes_md: string | null
  apk_file: string | null
  apk_sha256: string | null
  apk_size: number | null
  exe_file: string | null
  exe_sha256: string | null
  exe_size: number | null
  /** APP 的整数版本号（manifest.json 的 versionCode）；只发网页版本或 Windows 版本时为 null */
  app_version_code: number | null
  /** APP 的热更新包（.wgt）文件名，属于 app_version_code 那一版 */
  ota_file: string | null
  ota_sha256: string | null
  ota_size: number | null
  /** 热更新包的最低兼容 APP 版本号；为 null 表示只给 app_version_code 那一版的 apk 用 */
  ota_min_apk_code: number | null
  /** 1 = 这条发布包含网页版本 */
  has_web: number
  requirements: string | null
  published_by: string | null
  /** 发布时间，毫秒时间戳 */
  published_at: number
}

/** banks 索引行（不含 file_* 内部字段） */
export interface BankRow {
  id: string
  subject_code: string
  mode: string
  title: string
  source: string | null
  note: string | null
  question_count: number
  updated_at: number
  /** 经后台上传这套题库的管理员姓名；直接放文件再同步索引的为 null（前端显示「—」） */
  uploader_name: string | null
}

/**
 * @description 某科目某 mode 的题库列表（答题/背诵页题库下拉、后台题库列表）
 * @param subjectCode 科目 code
 * @param mode quiz | recite
 * @returns 按 updated_at 降序；带上传人姓名（LEFT JOIN，上传人被删除后仍显示原姓名）
 */
export function listBanks(subjectCode: string, mode: string): BankRow[] {
  return getDb().prepare(`
    SELECT b.id, b.subject_code, b.mode, b.title, b.source, b.note, b.question_count, b.updated_at, a.name AS uploader_name
    FROM banks b LEFT JOIN admins a ON a.id = b.uploaded_by
    WHERE b.subject_code = ? AND b.mode = ?
    ORDER BY b.updated_at DESC
  `).all(subjectCode, mode) as BankRow[]
}

/** 含内部文件字段的完整行（服务端读正文用） */
export interface BankMeta extends BankRow {
  file_path: string
  file_name: string
  file_mtime: number
}

/**
 * @description 按 id 取单条 banks 行（含文件路径，供读正文）
 * @param id 题库 id
 * @returns 完整行或 undefined
 */
export function getBankMeta(id: string): BankMeta | undefined {
  return getDb().prepare('SELECT * FROM banks WHERE id = ?').get(id) as BankMeta | undefined
}

/** 知识点行 */
export interface KnowledgeRow {
  id: string
  subject_code: string
  kind: 'pdf' | 'link'
  title: string
  file_path: string | null
  url: string | null
  size_bytes: number | null
  created_at: number
}

/**
 * @description 某科目的知识点列表（PDF 与链接混排，新→旧）
 * @param subjectCode 科目 code；传空串返回全部（后台管理用）
 */
export function listKnowledge(subjectCode: string = ''): KnowledgeRow[] {
  const db = getDb()
  if (subjectCode) {
    return db.prepare('SELECT * FROM knowledge_items WHERE subject_code = ? ORDER BY created_at DESC').all(subjectCode) as KnowledgeRow[]
  }
  return db.prepare('SELECT * FROM knowledge_items ORDER BY created_at DESC').all() as KnowledgeRow[]
}

/**
 * @description 取单条知识点行
 * @param id 知识点 id
 */
export function getKnowledgeMeta(id: string): KnowledgeRow | undefined {
  return getDb().prepare('SELECT * FROM knowledge_items WHERE id = ?').get(id) as KnowledgeRow | undefined
}
