// @description 生成新密钥（管理员）：随机明文只在本次响应返回一次，库里只存 sha256
// 只认浏览器登录会话，不接受 AI 密钥：一把密钥不该能再造出新的密钥
// 不再接受 scopes 参数：用户要求去掉只读密钥（2026-12-28），以后这里生成的密钥一律是读写的，scopes 固定写 webmcp:rw。
//   以前生成的只读密钥（scopes 为 webmcp:read）库里可能还有，仍按原样生效（只能发 GET）；那段拦截保留在
//   server/utils/auth.ts 的 requireApiKey 里作兼容，本接口不再产出这类密钥
// @see ../quiz-v2-目录树.md
import { createHash, randomBytes } from 'node:crypto'

export default defineEventHandler(async (event) => {
  const auth = requireAuth(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const body = await readBody(event)
  const name = String(body?.name ?? '').trim()
  if (!name) throw createError({ statusCode: 422, statusMessage: '密钥名称不能为空' })

  const plain = `sk-${randomBytes(24).toString('base64url')}`
  const keyHash = createHash('sha256').update(plain).digest('hex')
  const id = `key_${randomBytes(6).toString('hex')}`
  // scopes 固定为 webmcp:rw（读写）；status 固定为 active——密钥不再有吊销态，不要了就整行删除（见 ./delete/[id].delete.ts）
  getDb().prepare('INSERT INTO ai_keys(id, admin_id, name, key_hash, key_preview, scopes, status, created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(id, auth.id, name, keyHash, `${plain.slice(0, 6)}…${plain.slice(-4)}`, 'webmcp:rw', 'active', Date.now())

  writeAudit(auth.id, 'create_key', name, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, id, key: plain }
})
