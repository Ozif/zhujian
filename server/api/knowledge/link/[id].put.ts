// @description 编辑知识链接（管理员）：改标题 / URL
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  const body = await readBody(event)
  const url = body?.url !== undefined ? String(body.url).trim() : undefined
  if (url !== undefined && !/^https?:\/\/\S+$/i.test(url)) throw createError({ statusCode: 422, statusMessage: '链接需以 http:// 或 https:// 开头' })

  if (!updateKnowledge(id, { title: body?.title !== undefined ? String(body.title).trim() || undefined : undefined, url })) {
    throw createError({ statusCode: 404, statusMessage: '链接不存在' })
  }
  writeAudit(auth.id, 'edit_link', id, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
