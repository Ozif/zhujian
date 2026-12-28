// @description 密钥吊销 / 启用：仅改 status，不碰 hash。普通管理员只能操作自己创建的密钥；超级管理员可以操作任何人的
// 只认浏览器登录会话，不接受 AI 密钥：避免一把密钥把别的密钥吊销或重新启用
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  const body = await readBody(event)
  const status = String(body?.status ?? '')
  if (status !== 'active' && status !== 'revoked') throw createError({ statusCode: 422, statusMessage: 'status 仅支持 active 或 revoked' })

  // 先确认密钥存在、且是自己的（超管不受限），再改
  const db = getDb()
  const row = db.prepare('SELECT admin_id FROM ai_keys WHERE id = ?').get(id) as { admin_id: string } | undefined
  if (!row) throw createError({ statusCode: 404, statusMessage: '密钥不存在' })
  if (row.admin_id !== auth.id && auth.role !== 'super_admin') {
    throw createError({ statusCode: 403, statusMessage: '无权操作其他管理员创建的密钥' })
  }

  db.prepare('UPDATE ai_keys SET status = ? WHERE id = ?').run(status, id)
  writeAudit(auth.id, status === 'revoked' ? 'revoke_key' : 'enable_key', id, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
