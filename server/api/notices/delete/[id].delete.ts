// @description 删除公告（需登录）
// @see ../../../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  const id = getRouterParam(event, 'id') ?? ''

  const row = getNotice(id)
  if (!row || !deleteNotice(id)) throw createError({ statusCode: 404, statusMessage: '公告不存在' })
  writeAudit(auth.id, 'delete_notice', row.content, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
