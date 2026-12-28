// @description 删除知识链接（管理员）
// @see ../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  if (!deleteKnowledge(id)) throw createError({ statusCode: 404, statusMessage: '链接不存在' })
  writeAudit(auth.id, 'delete_link', id, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
