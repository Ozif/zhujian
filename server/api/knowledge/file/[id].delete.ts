// @description 删除知识点 PDF（管理员）：先删记录 → 再删文件
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  const item = getKnowledgeMeta(id)
  if (!item || item.kind !== 'pdf') throw createError({ statusCode: 404, statusMessage: '文件不存在' })

  deleteKnowledge(id)
  const delErr = item.file_path ? await deleteKnowledgePdf(item.file_path) : null
  if (delErr) throw createError({ statusCode: 500, statusMessage: delErr.message })

  writeAudit(auth.id, 'delete_pdf', item.title, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
