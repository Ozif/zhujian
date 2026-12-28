// @description 首次建库脚本：建表 + 种子科目 + 扫描 data/ 灌索引 + 可选导入旧站数据（幂等，可反复执行）
// @see ../quiz-v2-目录树.md；运行：npm run migrate
// 可选参数：--from <旧站data目录>  把旧站的题库 JSON / 知识点 PDF 导入到本项目 data/ 下再建索引
//           --knowledge-subject <科目code>  知识点判断不出科目时的兜底归属（如 falv）
//           --admin <姓名> --password <密码>  创建第一个超级管理员（仅在 admins 表为空时生效）
// 不用参数也会做的一件事：data/release/releases.json（旧站的版本发布记录）存在时，把它导进 releases 表，见「第 5 步」
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { initSchema } from '../server/utils/db'
import { syncIndexFromDataDir } from '../server/utils/sync'
import { hashPassword } from '../server/utils/password'
import { matchSubjectByFileName } from '../server/utils/subjects'
import { createKnowledge } from '../server/utils/knowledge'

/** 旧站 releases.json 里挂在一条发布下的文件（安装包或热更新包） */
interface OldReleaseFile {
  file: string
  size: number
  sha256?: string
}

/** 旧站 releases.json 里的单条发布记录（只列导入要用的字段） */
interface OldRelease {
  id: string
  version: string
  /** web 仅网页 / app 仅 APP / web+app 两者都有 */
  platform: string
  /** 打包时 manifest.json 的 versionCode；网页版本的记录为 null */
  appVersionCode: number | null
  appVersionName: string | null
  /** ISO 时间字符串 */
  date: string
  notes: string
  apk?: OldReleaseFile
  ota?: OldReleaseFile & { minApkCode: number }
}

// ---- 解析命令行参数 ----
const args = process.argv.slice(2)
const argOf = (key: string): string | null => {
  const i = args.indexOf(key)
  return i >= 0 && args[i + 1] ? args[i + 1] : null
}
const fromDir = argOf('--from')
const knowledgeSubject = argOf('--knowledge-subject')
const adminName = argOf('--admin')
const adminPassword = argOf('--password')

const dataDir = join(process.cwd(), 'data')
for (const d of ['quiz', 'recite', 'knowledge']) mkdirSync(join(dataDir, d), { recursive: true })

const db = new Database(join(dataDir, 'index.db'))
db.pragma('journal_mode = WAL')

// ---- 第 1 步：建表 + 种子科目 ----
initSchema(db)
console.log('[migrate] 建表完成，科目：')
for (const s of db.prepare('SELECT code, name, seal FROM subjects ORDER BY sort').all()) {
  console.log(`  ${s.seal}  ${s.name} (${s.code})`)
}

// 知识点归哪个科目：先按文件名 / 标题的关键字，判不出再用命令行指定的兜底科目（关键字从 subjects 表读，建表那一步已经灌好）
const knowledgeSubjectOf = (name: string): string | null => matchSubjectByFileName(name, db) ?? knowledgeSubject

// ---- 第 2 步：可选——从旧站导入 ----
if (fromDir) {
  if (!existsSync(fromDir)) {
    console.error(`[migrate] 旧站目录不存在：${fromDir}`)
    process.exit(1)
  }
  // 题库 JSON
  let copied = 0
  for (const mode of ['quiz', 'recite']) {
    const src = join(fromDir, mode)
    if (!existsSync(src)) continue
    for (const f of readdirSync(src)) {
      if (!f.toLowerCase().endsWith('.json') || f === 'index.json') continue
      const dest = join(dataDir, mode, f)
      if (!existsSync(dest)) {
        copyFileSync(join(src, f), dest)
        copied++
      }
    }
  }
  console.log(`[migrate] 从旧站复制题库 JSON：${copied} 个（已存在的跳过）`)

  // 知识点 PDF（先复制到 data/knowledge/ 根目录，下一步再按科目归位并入索引）
  const knSrc = join(fromDir, 'knowledge')
  let pdfCount = 0
  if (existsSync(knSrc)) {
    for (const f of readdirSync(knSrc)) {
      if (!f.toLowerCase().endsWith('.pdf')) continue
      const dest = join(dataDir, 'knowledge', f)
      // 已经按科目归位到 {科目}/ 下的不重复复制（否则每次运行都会先复制回根目录、再在第 3 步删掉）
      const subject = knowledgeSubjectOf(f)
      if (existsSync(dest) || (subject && existsSync(join(dataDir, 'knowledge', subject, f)))) continue
      copyFileSync(join(knSrc, f), dest)
      pdfCount++
    }
    console.log(`[migrate] 从旧站复制知识点 PDF：${pdfCount} 个`)
  }
}

// ---- 第 3 步：知识点入索引 ----
// data/knowledge/ 按约定是 {科目}/{文件名}.pdf。直接落在根目录下的 PDF（--from 复制来的，或 scp 直传到根目录的）
// 站点看不到，这里把它们按科目归位并写进 knowledge_items。科目先按文件名关键字判断，判断不出的用 --knowledge-subject 兜底
const knDir = join(dataDir, 'knowledge')
const indexedByPath = db.prepare('SELECT 1 FROM knowledge_items WHERE file_path = ?')
let knCount = 0

for (const f of readdirSync(knDir)) {
  const full = join(knDir, f)
  if (!statSync(full).isFile() || !f.toLowerCase().endsWith('.pdf')) continue

  const subject = knowledgeSubjectOf(f)
  if (!subject) {
    console.log(`  ! 知识点「${f}」判断不出所属科目，已跳过（用 --knowledge-subject 指定）`)
    continue
  }

  // 归位到 {科目}/ 下。目标已存在同名文件时：内容大小一致说明是同一份的重复副本，删掉根目录这份；否则保留并改名，交给人判断
  const rel = `knowledge/${subject}/${f}`
  const dest = join(knDir, subject, f)
  mkdirSync(join(knDir, subject), { recursive: true })
  if (existsSync(dest)) {
    if (statSync(dest).size === statSync(full).size) unlinkSync(full)
    else renameSync(full, `${full}.dup`)
  } else {
    renameSync(full, dest)
  }

  if (!indexedByPath.get(rel)) {
    createKnowledge({ subject_code: subject, kind: 'pdf', title: f.replace(/\.pdf$/i, ''), file_path: rel, size_bytes: statSync(dest).size })
    knCount++
    console.log(`  + 知识点 PDF「${f}」→ ${subject}`)
  }
}

// 已经按科目放在 {科目}/ 目录下、但还没进 knowledge_items 的 PDF：整目录拷贝过来的数据、或后台删了记录又把文件放回来的情况。
// 目录名就是科目码；不是科目的目录不碰。按 file_path 查重，已入索引的跳过
const subjectCodes = new Set((db.prepare('SELECT code FROM subjects').all() as Array<{ code: string }>).map(r => r.code))
for (const dir of readdirSync(knDir)) {
  if (!subjectCodes.has(dir)) continue
  const dirPath = join(knDir, dir)
  if (!statSync(dirPath).isDirectory()) continue
  for (const f of readdirSync(dirPath)) {
    if (!f.toLowerCase().endsWith('.pdf')) continue
    const rel = `knowledge/${dir}/${f}`
    if (indexedByPath.get(rel)) continue
    createKnowledge({ subject_code: dir, kind: 'pdf', title: f.replace(/\.pdf$/i, ''), file_path: rel, size_bytes: statSync(join(dirPath, f)).size })
    knCount++
    console.log(`  + 知识点 PDF「${f}」→ ${dir}（已在科目目录下，补进索引）`)
  }
}

// 旧站的飞书链接：按「科目 + 标题」去重，已存在的不再添加（地址以新站后台里改过的为准）
const linksFile = fromDir ? join(fromDir, 'knowledge', 'feishu-links.json') : null
if (linksFile && existsSync(linksFile)) {
  const links = JSON.parse(readFileSync(linksFile, 'utf-8')) as Array<{ title: string; url: string }>
  const linkExists = db.prepare("SELECT 1 FROM knowledge_items WHERE subject_code = ? AND kind = 'link' AND title = ?")
  for (const l of links) {
    const subject = knowledgeSubjectOf(l.title)
    if (!subject) {
      console.log(`  ! 知识点链接「${l.title}」判断不出所属科目，已跳过（用 --knowledge-subject 指定）`)
      continue
    }
    if (linkExists.get(subject, l.title)) continue
    createKnowledge({ subject_code: subject, kind: 'link', title: l.title, url: l.url })
    knCount++
    console.log(`  + 知识点链接「${l.title}」→ ${subject}`)
  }
}
if (knCount) console.log(`[migrate] 知识点新入索引：${knCount} 条`)

// ---- 第 4 步：灌索引（首次只增改不删）----
const report = syncIndexFromDataDir(db, dataDir, false)
console.log(`[migrate] 索引：新增 ${report.added.length} · 更新 ${report.updated.length} · 跳过 ${report.errors.length}`)
for (const a of report.added) console.log(`  + ${a.title}`)
for (const e of report.errors) console.log(`  ! ${e}`)

// ---- 第 5 步：可选——把旧站的版本发布记录导进 releases 表 ----
// 旧站的版本发布中心把记录存在 data/release/releases.json（安装包在 apks/、热更新包在 ota/），新版存在 releases 表里。
// 迁移时把那份 JSON 连同文件拷进本项目的 data/release/（安装包放 apk/、热更新包放 ota/），这一步把记录导进表。
// 幂等：同一条记录以 JSON 为准覆盖，可以反复运行。没有这个文件就什么都不做
const releasesJson = join(dataDir, 'release', 'releases.json')
if (existsSync(releasesJson)) {
  const store = JSON.parse(readFileSync(releasesJson, 'utf-8')) as { releases: OldRelease[] }
  const fileExists = (dir: 'apk' | 'ota', file: string) => existsSync(join(dataDir, 'release', dir, file))
  const insertRelease = db.prepare(`
    INSERT OR REPLACE INTO releases(id, version, version_name, notes_md, apk_file, apk_sha256, apk_size, exe_file, exe_sha256, exe_size,
      app_version_code, ota_file, ota_sha256, ota_size, ota_min_apk_code, has_web, requirements, published_by, published_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `)
  let imported = 0
  let skippedWeb = 0
  for (const r of store.releases ?? []) {
    // 纯网页版本的记录说的是旧站（「v0.1.1：竹简学习台首个版本」），而新版是重写的 2.0：
    // 带进来会让发布页把旧站的版本号显示成「当前网页版本」，所以不导
    if (r.platform === 'web') {
      skippedWeb++
      continue
    }
    // 安装包没拷过来：导进来也是一条下载不了的发布，整条跳过并报告
    if (r.apk && !fileExists('apk', r.apk.file)) {
      console.log(`  ! 发布 v${r.version}：安装包 ${r.apk.file} 不在 data/release/apk/ 下，整条跳过`)
      continue
    }
    // 热更新包没拷过来：这条照常导，只是当作没有热更新包
    let ota = r.ota
    if (ota && !fileExists('ota', ota.file)) {
      console.log(`  ! 发布 v${r.version}：热更新包 ${ota.file} 不在 data/release/ota/ 下，这条按「没有热更新包」导入`)
      ota = undefined
    }
    // 旧站的 appVersionName 就是版本号字符串（"0.1.4"），新版的 version_name 是给人看的别名：
    // 两者相同就不填，免得发布页显示成「v0.1.4 · 0.1.4」
    const versionName = r.appVersionName && r.appVersionName !== r.version ? r.appVersionName : null
    // 发布时间：旧站存 ISO 时间字符串，新版存毫秒时间戳；解析不出来就按现在算
    const parsedAt = Date.parse(r.date)
    const publishedAt = Number.isNaN(parsedAt) ? Date.now() : parsedAt
    insertRelease.run(
      r.id, r.version, versionName, r.notes || null,
      r.apk?.file ?? null, r.apk?.sha256 ?? null, r.apk?.size ?? null,
      null, null, null,
      r.appVersionCode ?? null,
      ota?.file ?? null, ota?.sha256 ?? null, ota?.size ?? null, ota ? (ota.minApkCode ?? r.appVersionCode ?? null) : null,
      r.platform === 'app' ? 0 : 1, null, null, publishedAt,
    )
    imported++
    const appCodeText = r.appVersionCode ? `（APP 版本号 ${r.appVersionCode}）` : ''
    console.log(`  + 发布 v${r.version}${appCodeText}`)
  }
  const skippedText = skippedWeb ? `，跳过纯网页版本 ${skippedWeb} 条（旧站的网页版本与新版无关）` : ''
  console.log(`[migrate] 发布记录：导入 ${imported} 条${skippedText}`)
}

// ---- 第 6 步：可选——创建第一个超管 ----
if (adminName && adminPassword) {
  const count = (db.prepare('SELECT COUNT(*) AS n FROM admins').get() as { n: number }).n
  if (count > 0) {
    console.log('[migrate] 已有管理员，跳过创建')
  } else {
    db.prepare('INSERT INTO admins(id, name, role, status, password_hash) VALUES(?,?,?,?,?)')
      .run(`adm_${Date.now().toString(36)}`, adminName, 'super_admin', 'active', hashPassword(adminPassword))
    console.log(`[migrate] 已创建超级管理员：${adminName}`)
  }
}

db.close()
