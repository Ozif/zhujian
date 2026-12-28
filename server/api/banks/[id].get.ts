// @description 题库正文：按 id 查索引行 → 读一次 JSON（全站唯一的题库正文读口）
// @see ../quiz-v2-目录树.md；题库正文是唯一真源，本接口只读不改
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  const meta = getBankMeta(id)
  if (!meta) throw createError({ statusCode: 404, statusMessage: '题库不存在' })

  const bank = await readBankJson(meta.file_path)
  if (bank instanceof Error) throw createError({ statusCode: 500, statusMessage: bank.message })

  return { ...bank, _index: { id: meta.id, subject_code: meta.subject_code, mode: meta.mode, title: meta.title, question_count: meta.question_count, updated_at: meta.updated_at } }
})
