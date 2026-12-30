import { statSync } from 'node:fs'
import { validateBankPayload } from '../../../../shared/utils/bank-validate'
// @description 编辑题库（管理员）：校验 → 覆写 JSON 文件 → 刷新索引行（题数/mtime）→ 审计
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  const meta = getBankMeta(id)
  if (!meta) throw createError({ statusCode: 404, statusMessage: '题库不存在' })

  const body = await readBody(event)
  const bank = body?.bank
  if (typeof bank !== 'object' || bank === null) throw createError({ statusCode: 422, statusMessage: '缺少题库内容' })
  if (Buffer.byteLength(JSON.stringify(bank), 'utf-8') > 2 * 1024 * 1024) throw createError({ statusCode: 413, statusMessage: '题库超过 2MB 限制' })

  const result = validateBankPayload(bank)
  if (!result.ok) throw createError({ statusCode: 422, statusMessage: result.errors.join('；'), data: { errors: result.errors } })

  const writeErr = await writeBankJson(meta.file_path, bank)
  if (writeErr) throw createError({ statusCode: 500, statusMessage: writeErr.message })

  const stat = statSync(resolveDataPath(meta.file_path) as string)
  const mtime = Math.floor(stat.mtimeMs)
  getDb().prepare('UPDATE banks SET title = ?, source = ?, note = ?, question_count = ?, file_mtime = ?, updated_at = ? WHERE id = ?')
    .run(String((bank as any).meta.title), String((bank as any).meta.source ?? ''), String((bank as any).meta.note ?? ''),
      Array.isArray((bank as any).questions) ? (bank as any).questions.length : 0, mtime, mtime, id)

  writeAudit(auth.id, 'edit_bank', meta.file_name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
