// @description 索引同步：扫描 data/quiz|recite 下全部 JSON → 与 banks 表比对 → 补建 / 更新 / 清除
// @see ../quiz-v2-目录树.md；后台「同步索引」按钮（resync.post.ts）与 scripts/migrate.ts 共用本文件
// 场景：管理员直接 scp 上传题库绕过了 API，索引缺失——点一下就能重建。幂等，可反复执行
// 设计约束：纯函数，不依赖 Nitro；db 由调用方传入
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type Database from 'better-sqlite3'
import { matchSubjectByFileName } from './subjects'

export interface SyncReport {
  /** 新建索引的题库（id + 标题） */
  added: Array<{ id: string; title: string }>
  /** 更新索引的题库（文件 mtime 变了） */
  updated: Array<{ id: string; title: string }>
  /** 因文件已删而清除的索引 */
  removed: string[]
  /** 跳过的文件与原因（解析失败 / 科目识别不出 / 示例文件） */
  errors: string[]
}

/** 同步范围：子目录名即 banks.mode */
const MODE_DIRS = ['quiz', 'recite'] as const

/**
 * @description 题库 id 生成规则：{mode}:{科目code}:{文件名(不含 .json)}
 * 例：quiz:xiandai:线性代数_ch一 —— 可读、可直接在 URL 里用、同一文件无论走上传还是同步 id 都一致
 * 说明：文件名含中文和空格时由路由层自动做 URL 编解码，这里不做编码以保持可读
 * @param mode quiz | recite
 * @param fileName 含扩展名的文件名
 * @param subjectCode 科目 code（文件名前缀能识别出科目时传入）
 */
export function bankIdOf(mode: string, fileName: string, subjectCode: string): string {
  return `${mode}:${subjectCode}:${fileName.replace(/\.json$/i, '')}`
}

/**
 * @description 从题库 id 反解 mode / 科目 / 文件名（调试与下载用）
 * @param id 题库 id
 * @returns 解析结果；格式不对返回 Error
 */
export function parseBankId(id: string): { mode: string; subject: string; fileName: string } | Error {
  const parts = id.split(':')
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return new Error('题库 id 格式错误')
  return { mode: parts[0], subject: parts[1], fileName: `${parts[2]}.json` }
}

/**
 * @description 把 data/ 目录现状同步进 banks 表
 * @param db 已建表的 SQLite 连接
 * @param dataDir data 根目录绝对路径
 * @param removeMissing true = 清除无文件对应的索引行（后台「同步索引」）；false = 只增改不删（首次建库）
 * @returns 同步报告，前端直接展示
 */
export function syncIndexFromDataDir(db: Database.Database, dataDir: string, removeMissing: boolean): SyncReport {
  const report: SyncReport = { added: [], updated: [], removed: [], errors: [] }

  // ---- 第 1 步：收集文件系统现状 ----
  interface FileFact { id: string; mode: string; fileName: string; filePath: string; mtime: number; title: string; source: string; note: string; count: number; subject: string }
  const facts: FileFact[] = []

  for (const mode of MODE_DIRS) {
    const dir = join(dataDir, mode)
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      continue // 目录不存在就跳过，不报错
    }
    for (const fileName of entries) {
      if (!fileName.toLowerCase().endsWith('.json')) continue
      // 旧站的 index.json 是给 AI 看的格式示例，不是题库
      if (fileName === 'index.json') continue

      const filePath = `${mode}/${fileName}`
      const abs = join(dir, fileName)
      let parsed: Record<string, unknown>
      try {
        parsed = JSON.parse(readFileSync(abs, 'utf-8'))
      } catch {
        report.errors.push(`${filePath}：不是合法 JSON`)
        continue
      }

      // 科目靠文件名前缀识别（旧站题库平铺，没有科目目录）。关键字从 subjects 表读，后台改了科目这里跟着变
      const subject = matchSubjectByFileName(fileName, db)
      if (!subject) {
        // 提示里列出各科目名称，新增科目后不用回来改这句话
        const hints = (db.prepare('SELECT name FROM subjects ORDER BY sort').all() as Array<{ name: string }>).map(s => s.name).join(' / ')
        report.errors.push(`${filePath}：文件名无法识别科目（需以 ${hints} 等开头）`)
        continue
      }

      const meta = (parsed.meta ?? {}) as Record<string, unknown>
      const questions = Array.isArray(parsed.questions) ? parsed.questions : null
      if (!questions) {
        report.errors.push(`${filePath}：缺少 questions 数组`)
        continue
      }

      facts.push({
        id: bankIdOf(mode, fileName, subject),
        mode,
        fileName,
        filePath,
        mtime: Math.floor(statSync(abs).mtimeMs),
        title: String(meta.title ?? fileName.replace(/\.json$/i, '')),
        source: String(meta.source ?? ''),
        note: String(meta.note ?? ''),
        count: questions.length,
        subject,
      })
    }
  }

  // ---- 第 2 步：与库内现状比对 ----
  const existing = new Map(
    (db.prepare('SELECT id, file_mtime FROM banks').all() as Array<{ id: string; file_mtime: number }>)
      .map(r => [r.id, r.file_mtime]),
  )

  // 用 UPSERT 而不是 INSERT OR REPLACE：REPLACE 是整行替换，会把这次没列出的列（上传人 uploaded_by）冲成空；
  // ON CONFLICT 只改列出来的这几列，经后台上传的题库同步后仍记着是谁传的
  const upsert = db.prepare(`
    INSERT INTO banks(id, subject_code, mode, title, source, note, question_count, file_path, file_name, file_mtime, updated_at)
    VALUES(@id, @subject, @mode, @title, @source, @note, @count, @filePath, @fileName, @mtime, @mtime)
    ON CONFLICT(id) DO UPDATE SET
      subject_code = excluded.subject_code, mode = excluded.mode, title = excluded.title, source = excluded.source,
      note = excluded.note, question_count = excluded.question_count, file_path = excluded.file_path,
      file_name = excluded.file_name, file_mtime = excluded.file_mtime, updated_at = excluded.updated_at
  `)

  const runAll = db.transaction(() => {
    for (const f of facts) {
      const prev = existing.get(f.id)
      upsert.run(f)
      if (prev === undefined) report.added.push({ id: f.id, title: f.title })
      else if (prev !== f.mtime) report.updated.push({ id: f.id, title: f.title })
      existing.delete(f.id)
    }

    // ---- 第 3 步：清除失效行 ----
    if (removeMissing) {
      const del = db.prepare('DELETE FROM banks WHERE id = ?')
      for (const id of existing.keys()) {
        del.run(id)
        report.removed.push(id)
      }
    }
  })
  runAll()

  return report
}
