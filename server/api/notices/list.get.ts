// @description 全部公告（需登录，含已停用的）：后台「公告」页签用
// @see ../../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  return listNotices(false)
})
