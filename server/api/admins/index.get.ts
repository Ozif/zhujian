// @description 管理员列表（仅超管；不含 password_hash）
// @see ../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const auth = requireSuperAdmin(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  return listAdmins()
})
