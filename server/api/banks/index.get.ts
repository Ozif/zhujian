// @description 题库列表：?subject=&mode= → SQLite 索引，0 文件 IO（答题/背诵页题库下拉）
// @see ../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const q = getQuery(event)
  const subject = String(q.subject ?? '')
  const mode = String(q.mode ?? '')
  if (mode !== 'quiz' && mode !== 'recite') {
    throw createError({ statusCode: 422, statusMessage: 'mode 仅支持 quiz 或 recite' })
  }
  return listBanks(subject, mode)
})
