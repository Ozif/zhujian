// @description 后台登录：姓名 + 密码 → 签发 zj_admin 会话 cookie；失败统一提示不区分原因
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const name = String(body?.name ?? '').trim()
  const password = String(body?.password ?? '')
  if (!name || !password) throw createError({ statusCode: 422, statusMessage: '请输入姓名和密码' })

  const admin = getAdminByName(name)
  // 账号不存在与密码错误返回同一提示，避免被枚举
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    throw createError({ statusCode: 401, statusMessage: '姓名或密码错误' })
  }
  if (admin.status !== 'active') throw createError({ statusCode: 403, statusMessage: '账号已停用' })

  issueSession(event, admin.id)
  getDb().prepare('UPDATE admins SET last_login_at = ? WHERE id = ?').run(Date.now(), admin.id)
  writeAudit(admin.id, 'login', admin.name, getRequestIp(event))
  return { id: admin.id, name: admin.name, role: admin.role }
})
