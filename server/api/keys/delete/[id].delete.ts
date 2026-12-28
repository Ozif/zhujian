// @description 删除密钥（管理员）：直接从 ai_keys 表删掉这一行（硬删除），用它调接口会立即失效
// 用户要求（2026-12-28）：密钥不再有「吊销」态，不要了就删除、以后不再使用。
//   之所以能直接删行：ai_keys 没有被别的表外键引用，删掉不会有连带影响（审计日志里记的是密钥名称，不引用 ai_keys 的行）
// 只认浏览器登录会话，不接受 AI 密钥：避免一把密钥把别的密钥删掉（与原「吊销 / 启用」接口的口径一致）
// 归属校验：普通管理员只能删自己创建的密钥；超级管理员可以删任何人的
// @see ../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const auth = requireAuth(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''

  // 先确认密钥存在、且是自己的（超管不受限），再删。顺带取出名称，写审计时记下来
  const db = getDb()
  const row = db.prepare('SELECT admin_id, name FROM ai_keys WHERE id = ?').get(id) as { admin_id: string; name: string } | undefined
  if (!row) throw createError({ statusCode: 404, statusMessage: '密钥不存在' })
  if (row.admin_id !== auth.id && auth.role !== 'super_admin') {
    throw createError({ statusCode: 403, statusMessage: '无权操作其他管理员创建的密钥' })
  }

  db.prepare('DELETE FROM ai_keys WHERE id = ?').run(id)
  writeAudit(auth.id, 'delete_key', row.name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
