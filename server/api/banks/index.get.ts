// @description 题库列表：?subject=&mode= → SQLite 索引，0 文件 IO（答题/背诵页题库下拉、后台题库列表）
// @see ../quiz-v2-目录树.md
// 上传人姓名（uploader_name）只给登录的管理员看——后台题库列表要显示「由哪个管理员上传」；公开的题库下拉不需要它，不带身份的请求拿不到这一项
export default defineEventHandler((event) => {
  const q = getQuery(event)
  const subject = String(q.subject ?? '')
  const mode = String(q.mode ?? '')
  if (mode !== 'quiz' && mode !== 'recite') {
    throw createError({ statusCode: 422, statusMessage: 'mode 仅支持 quiz 或 recite' })
  }
  const rows = listBanks(subject, mode)
  const auth = requireAuth(event)
  if (!(auth instanceof AuthError)) return rows
  return rows.map(({ uploader_name: _uploaderName, ...rest }) => rest)
})
