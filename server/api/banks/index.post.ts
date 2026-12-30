// @description 上传题库（管理员）：校验 → 先写 JSON 文件 → 后写索引；入库失败删文件补偿
// @see ../quiz-v2-目录树.md；文件落 data/{mode}/{科目名}_{标题}.json，与旧站平铺规则一致（同步索引按文件名前缀识别科目）
import { statSync } from 'node:fs'
import { validateBankPayload } from '../../../shared/utils/bank-validate'

/** 题库 meta 的类型收窄（validateBankPayload 已保证结构） */
interface BankMetaShape {
  title: string
  source?: string
  note?: string
}

export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  // ---- 1. 参数校验 ----
  const body = await readBody(event)
  const mode = String(body?.mode ?? '')
  const subject = String(body?.subject ?? '')
  if (mode !== 'quiz' && mode !== 'recite') throw createError({ statusCode: 422, statusMessage: 'mode 仅支持 quiz 或 recite' })

  const db = getDb()
  const subjectRow = db.prepare('SELECT name FROM subjects WHERE code = ?').get(subject) as { name: string } | undefined
  if (!subjectRow) throw createError({ statusCode: 422, statusMessage: '科目不存在' })

  const bank = body?.bank
  if (typeof bank !== 'object' || bank === null) throw createError({ statusCode: 422, statusMessage: '缺少题库内容' })
  if (Buffer.byteLength(JSON.stringify(bank), 'utf-8') > 2 * 1024 * 1024) {
    throw createError({ statusCode: 413, statusMessage: '题库超过 2MB 限制' })
  }

  // ---- 2. 结构校验（与本地题库导入共用同一份校验器）----
  const result = validateBankPayload(bank)
  if (!result.ok) {
    throw createError({ statusCode: 422, statusMessage: result.errors.slice(0, 3).join('；'), data: { errors: result.errors } })
  }
  const meta = (bank as { meta: BankMetaShape }).meta
  const questions = (bank as { questions: unknown[] }).questions

  // ---- 3. 决定文件名：{科目名}_{标题}.json；非法字符替换；标题里已含科目名前缀则不重复 ----
  const safeTitle = meta.title.replace(/[\\/:*?"<>|]/g, '_').trim()
  const fileName = safeTitle.startsWith(subjectRow.name) ? `${safeTitle}.json` : `${subjectRow.name}_${safeTitle}.json`
  const filePath = `${mode}/${fileName}`

  // ---- 4. 先写文件 ----
  const writeErr = await writeBankJson(filePath, bank)
  if (writeErr) throw createError({ statusCode: 500, statusMessage: writeErr.message })

  // ---- 5. 后写索引；失败则删文件补偿 ----
  try {
    const mtime = Math.floor(statSync(resolveDataPath(filePath) as string).mtimeMs)
    db.prepare(`
      INSERT OR REPLACE INTO banks(id, subject_code, mode, title, source, note, question_count, file_path, file_name, file_mtime, updated_at, uploaded_by)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(bankIdOf(mode, fileName, subject), subject, mode, meta.title, meta.source ?? '', meta.note ?? '', questions.length, filePath, fileName, mtime, mtime, auth.id)
  } catch {
    await deleteBankJson(filePath)
    throw createError({ statusCode: 500, statusMessage: '索引写入失败，文件已回滚' })
  }

  writeAudit(auth.id, 'upload_bank', fileName, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, id: bankIdOf(mode, fileName, subject) }
})
