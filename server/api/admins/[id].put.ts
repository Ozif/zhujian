// @description 编辑管理员（仅超管）：改名 / 角色 / 状态 / 重置密码（按传入字段增量更新）
// 管理员账号的增删改只认浏览器登录会话，不接受 AI 密钥
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireSuperAdmin(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const id = getRouterParam(event, 'id') ?? ''
  const target = getAdminById(id)
  // 已删除的管理员视同不存在（软删除后行还在，见 [id].delete.ts）
  if (!target || target.status === 'deleted') throw createError({ statusCode: 404, statusMessage: '管理员不存在' })

  const body = await readBody(event)
  const role = body?.role !== undefined ? String(body.role) : null
  const status = body?.status !== undefined ? String(body.status) : null
  const password = typeof body?.password === 'string' && body.password ? String(body.password) : null
  if (role !== null && role !== 'admin' && role !== 'super_admin') throw createError({ statusCode: 422, statusMessage: '角色非法' })
  if (status !== null && status !== 'active' && status !== 'disabled') throw createError({ statusCode: 422, statusMessage: '状态非法' })
  if (password !== null && password.length < 6) throw createError({ statusCode: 422, statusMessage: '密码至少 6 位' })
  // 不能把自己降级或停用，避免最后一个超管锁死
  if (id === auth.id && ((role !== null && role !== 'super_admin') || (status !== null && status !== 'active'))) {
    throw createError({ statusCode: 422, statusMessage: '不能降级或停用自己' })
  }

  getDb().prepare(`
    UPDATE admins SET
      role = COALESCE(?, role),
      status = COALESCE(?, status),
      password_hash = COALESCE(?, password_hash)
    WHERE id = ?
  `).run(role, status, password !== null ? hashPassword(password) : null, id)

  writeAudit(auth.id, 'edit_admin', target.name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true }
})
