// @description 删除题库（管理员）：先删索引行 → 再删 JSON 文件（前端已二次确认）
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  const meta = getBankMeta(id)
  if (!meta) throw createError({ statusCode: 404, statusMessage: '题库不存在' })

  getDb().prepare('DELETE FROM banks WHERE id = ?').run(id)
  const delErr = await deleteBankJson(meta.file_path)
  if (delErr) throw createError({ statusCode: 500, statusMessage: `索引已删除，但文件删除失败：${delErr.message}` })

  writeAudit(auth.id, 'delete_bank', meta.file_name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
