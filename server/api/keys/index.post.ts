// @description 生成新密钥（管理员）：随机明文只在本次响应返回一次，库里只存 sha256
// 只认浏览器登录会话，不接受 AI 密钥：一把密钥不该能再造出新的密钥
// @see ../quiz-v2-目录树.md
import { createHash, randomBytes } from 'node:crypto'

export default defineEventHandler(async (event) => {
  const auth = requireAuth(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const body = await readBody(event)
  const name = String(body?.name ?? '').trim()
  const scopes = String(body?.scopes ?? 'webmcp:read')
  if (!name) throw createError({ statusCode: 422, statusMessage: '密钥名称不能为空' })

  const plain = `sk-${randomBytes(24).toString('base64url')}`
  const keyHash = createHash('sha256').update(plain).digest('hex')
  const id = `key_${randomBytes(6).toString('hex')}`
  getDb().prepare('INSERT INTO ai_keys(id, admin_id, name, key_hash, key_preview, scopes, status, created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(id, auth.id, name, keyHash, `${plain.slice(0, 6)}…${plain.slice(-4)}`, scopes, 'active', Date.now())

  writeAudit(auth.id, 'create_key', name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, id, key: plain }
})
