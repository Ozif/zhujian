// @description 科目管理列表（需登录）：全部科目 + 文件名关键字 + 创建人 + 各 mode 题库数。公开的 /api/subjects 只给学习页要用的字段
// @see ../../../quiz-v2-目录树.md；数据层见 server/utils/db.ts 的 listSubjectsForAdmin
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  return listSubjectsForAdmin()
})
