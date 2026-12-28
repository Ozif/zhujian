// @description 审计日志查询（管理员）：?admin= 按管理员筛选，新→旧
// @see ../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  const q = getQuery(event)
  return listAudit(String(q.admin ?? ''))
})
