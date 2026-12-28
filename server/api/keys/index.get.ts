// @description AI 密钥列表：只回 key_preview 掩码，永不下发完整密钥。普通管理员只看得到自己创建的；超级管理员看得到全部（带创建者姓名）
// @see ../quiz-v2-目录树.md
// 2026-12-28 用户反馈「两个用户密钥一样」：原先是查全表又不显示归属，两个账号登录看到的是同一份列表。改为按创建者隔离
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const db = getDb()
  if (auth.role === 'super_admin') {
    // 超级管理员：全部密钥 + 创建者姓名（创建者已被删除时姓名为空）
    return db.prepare(`
      SELECT k.id, k.admin_id, a.name AS admin_name, k.name, k.key_preview, k.scopes, k.status, k.created_at
      FROM ai_keys k LEFT JOIN admins a ON a.id = k.admin_id
      ORDER BY k.created_at DESC
    `).all()
  }
  return db.prepare(`
    SELECT id, admin_id, name, key_preview, scopes, status, created_at
    FROM ai_keys WHERE admin_id = ? ORDER BY created_at DESC
  `).all(auth.id)
})
