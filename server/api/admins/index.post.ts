// @description 添加管理员（仅超管）：姓名 + 密码 + 角色
// 管理员账号的增删改只认浏览器登录会话，不接受 AI 密钥
// @see ../quiz-v2-目录树.md
import { randomBytes } from 'node:crypto'

export default defineEventHandler(async (event) => {
  const auth = requireSuperAdmin(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const body = await readBody(event)
  const name = String(body?.name ?? '').trim()
  const password = String(body?.password ?? '')
  const role = String(body?.role ?? 'admin')
  if (!name) throw createError({ statusCode: 422, statusMessage: '姓名不能为空' })
  if (password.length < 6) throw createError({ statusCode: 422, statusMessage: '密码至少 6 位' })
  if (role !== 'admin' && role !== 'super_admin') throw createError({ statusCode: 422, statusMessage: '角色非法' })
  if (getAdminByName(name)) throw createError({ statusCode: 422, statusMessage: '姓名已存在' })

  const id = `adm_${randomBytes(5).toString('hex')}`
  getDb().prepare('INSERT INTO admins(id, name, role, status, password_hash) VALUES(?,?,?,?,?)')
    .run(id, name, role, 'active', hashPassword(password))
  writeAudit(auth.id, 'add_admin', name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, id }
})
