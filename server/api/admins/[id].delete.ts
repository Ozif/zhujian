// @description 删除管理员（仅超管）：不能删除自己。是软删除——把状态标记为 deleted，行本身保留
// @see ../quiz-v2-目录树.md
// 为什么不直接 DELETE：audit_logs.admin_id / ai_keys.admin_id 外键引用管理员表，而 better-sqlite3 默认开启外键约束，
// 硬删除一个登录过（有审计记录）的管理员会被数据库拒绝、接口报 500。审计记录又必须保留，所以标记删除即可：
// 已删除的管理员不能登录、不出现在列表、名下密钥一并删除，历史记录里的姓名照常显示
// 管理员账号的增删改只认浏览器登录会话，不接受 AI 密钥
export default defineEventHandler((event) => {
  const auth = requireSuperAdmin(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  if (id === auth.id) throw createError({ statusCode: 422, statusMessage: '不能删除自己' })
  const target = getAdminById(id)
  if (!target || target.status === 'deleted') throw createError({ statusCode: 404, statusMessage: '管理员不存在' })

  const db = getDb()
  db.transaction(() => {
    db.prepare("UPDATE admins SET status = 'deleted' WHERE id = ?").run(id)
    // 人已删除，名下密钥不能再用来访问站点：直接把这些密钥行删掉（用户要求密钥不再有吊销态，不要了就删除）。
    // 密钥没有被别的表引用，删行没有连带影响；以后也不再生成「已吊销」状态的密钥
    db.prepare('DELETE FROM ai_keys WHERE admin_id = ?').run(id)
  })()
  writeAudit(auth.id, 'delete_admin', target.name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
