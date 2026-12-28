// @description 管理员鉴权：cookie 会话（HMAC 签名，7 天）+ AI 密钥（Authorization: Bearer）+ 角色判断；密码哈希见 ./password.ts
// @see ../quiz-v2-目录树.md；登录沿用旧站思路，会话密钥持久化在 data/.auth-secret
// 错误约定：requireAuth / requireSuperAdmin / requireApiKey 失败不 throw，返回 AuthError 实例（带该回的 statusCode），
//   API 层写 `if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })`
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getDb } from './db'
import type { H3Event } from 'h3'

export const COOKIE_NAME = 'zj_admin'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

/**
 * 身份校验失败。statusCode 是该回给客户端的 HTTP 状态码：
 *   401 = 没有可用的身份（没登录、会话过期、密钥无效）
 *   403 = 身份是有效的，但权限不够（不是超级管理员、只读密钥要写）
 */
export class AuthError extends Error {
  statusCode: 401 | 403
  constructor(message: string, statusCode: 401 | 403 = 401) {
    super(message)
    this.statusCode = statusCode
  }
}

/**
 * @description 读取会话签名密钥，不存在则生成并持久化（重启后会话仍有效）
 */
function getSessionSecret(): string {
  const file = join(process.cwd(), 'data', '.auth-secret')
  if (existsSync(file)) return readFileSync(file, 'utf-8').trim()
  const secret = randomBytes(32).toString('hex')
  writeFileSync(file, secret, 'utf-8')
  return secret
}

export interface AdminSession {
  id: string
  name: string
  role: 'super_admin' | 'admin'
  /** true = 这次请求是凭 AI 密钥认证的，不是浏览器登录会话 */
  viaApiKey?: boolean
}

/** requireAuth 的可选项 */
export interface RequireAuthOptions {
  /** 是否接受 AI 密钥认证。默认接受；生成 / 修改密钥、管理管理员账号这类接口传 false——一把密钥不该能再造出密钥或改动账号 */
  allowApiKey?: boolean
}

/**
 * @description 校验请求中的会话 cookie，并查库确认管理员仍为启用状态
 * @param event H3 事件
 * @returns 会话信息；失败返回 AuthError 实例
 */
function sessionFromCookie(event: H3Event): AdminSession | AuthError {
  const token = getCookie(event, COOKIE_NAME)
  if (!token) return new AuthError('未登录')

  // token 格式：adminId.expire.sig
  const parts = token.split('.')
  if (parts.length !== 3) return new AuthError('会话格式错误')
  const [adminId, expireStr, sig] = parts
  const expected = createHmac('sha256', getSessionSecret()).update(`${adminId}.${expireStr}`).digest('hex')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return new AuthError('会话无效')

  const expire = Number(expireStr)
  if (!Number.isFinite(expire) || expire < Date.now()) return new AuthError('会话已过期')

  const admin = getDb().prepare('SELECT id, name, role, status FROM admins WHERE id = ?').get(adminId) as
    | { id: string; name: string; role: 'super_admin' | 'admin'; status: string }
    | undefined
  if (!admin || admin.status !== 'active') return new AuthError('账号不存在或已停用')

  return { id: admin.id, name: admin.name, role: admin.role }
}

/**
 * @description 校验请求头 Authorization: Bearer sk-… 里的 AI 密钥（后台「密钥」页签生成的那一类）
 *   给管理员的 AI 助手用：没有浏览器登录会话时，带上密钥直接调接口，以密钥创建者的身份生效
 *   库里只存密钥的 sha256，这里把传来的明文再算一次去比对
 *   只读密钥（scopes 不含 webmcp:rw）只能发 GET / HEAD 请求——这是历史兼容：2026-12-28 起用户要求去掉只读密钥，
 *   新生成的密钥都是读写（scopes 固定写 webmcp:rw，见 server/api/keys/index.post.ts），下面那段拦截只对库里以前生成的旧只读密钥起作用
 * @param event H3 事件
 * @returns 以密钥创建者身份生成的会话（viaApiKey 为 true）；失败返回 AuthError 实例（旧的只读密钥要写时为 403，其余为 401）
 */
export function requireApiKey(event: H3Event): AdminSession | AuthError {
  const header = getHeader(event, 'authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  if (!match) return new AuthError('未提供 AI 密钥（请求头应为 Authorization: Bearer sk-…）')

  const keyHash = createHash('sha256').update(match[1].trim()).digest('hex')
  const row = getDb().prepare(`
    SELECT k.scopes, k.status AS key_status, a.id, a.name, a.role, a.status AS admin_status
    FROM ai_keys k JOIN admins a ON a.id = k.admin_id
    WHERE k.key_hash = ?
  `).get(keyHash) as
    | { scopes: string; key_status: string; id: string; name: string; role: 'super_admin' | 'admin'; admin_status: string }
    | undefined
  if (!row || row.key_status !== 'active') return new AuthError('AI 密钥无效或已删除')
  if (row.admin_status !== 'active') return new AuthError('AI 密钥的创建者已停用或被删除')

  // 历史兼容：旧的只读密钥（scopes 不含 webmcp:rw）不能发写请求。新建的密钥都是读写，不会走到这个 403
  const method = getMethod(event)
  if (method !== 'GET' && method !== 'HEAD' && !row.scopes.split(/[,\s]+/).includes('webmcp:rw')) {
    return new AuthError('该 AI 密钥是只读的，不能执行写操作', 403)
  }
  return { id: row.id, name: row.name, role: row.role, viaApiKey: true }
}

/**
 * @description 校验请求的身份：先看登录会话 cookie，没有可用的会话再看有没有带 AI 密钥
 * @param event H3 事件
 * @param options allowApiKey 传 false 时只认登录会话
 * @returns 会话信息；两种方式都没通过时返回 AuthError 实例
 */
export function requireAuth(event: H3Event, options: RequireAuthOptions = {}): AdminSession | AuthError {
  const byCookie = sessionFromCookie(event)
  if (!(byCookie instanceof AuthError)) return byCookie

  // 没带 Authorization 头就不必查库
  if (options.allowApiKey === false || !getHeader(event, 'authorization')) return byCookie
  return requireApiKey(event)
}

/**
 * @description 要求超级管理员（发布、管理员管理）
 * @param event H3 事件
 * @param options 同 requireAuth
 * @returns 会话信息；非超管返回 AuthError 实例
 */
export function requireSuperAdmin(event: H3Event, options: RequireAuthOptions = {}): AdminSession | AuthError {
  const session = requireAuth(event, options)
  if (session instanceof AuthError) return session
  if (session.role !== 'super_admin') return new AuthError('需要超级管理员权限', 403)
  return session
}

/**
 * @description 给管理员签发会话 cookie 并写回响应
 * @param event H3 事件
 * @param adminId 管理员 id
 * @returns token 字符串
 */
export function issueSession(event: H3Event, adminId: string): string {
  const payload = `${adminId}.${Date.now() + SESSION_TTL_MS}`
  const sig = createHmac('sha256', getSessionSecret()).update(payload).digest('hex')
  const token = `${payload}.${sig}`
  setCookie(event, COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: SESSION_TTL_MS / 1000,
  })
  return token
}

/** 管理员行（不含密码） */
export interface AdminRow {
  id: string
  name: string
  role: 'super_admin' | 'admin'
  /** active 启用 | disabled 停用 | deleted 已删除（软删除：行保留给审计记录引用，不能登录、不进列表） */
  status: string
  last_login_at: number | null
}

/**
 * @description 管理员列表（不含 password_hash；不含已删除的）
 */
export function listAdmins(): AdminRow[] {
  return getDb().prepare("SELECT id, name, role, status, last_login_at FROM admins WHERE status != 'deleted' ORDER BY rowid").all() as AdminRow[]
}

/**
 * @description 按 id 取管理员（含密码哈希，仅登录与改密时用）。已删除的也能取到，调用方按 status 判断
 * @param id 管理员 id
 */
export function getAdminById(id: string): (AdminRow & { password_hash: string }) | undefined {
  return getDb().prepare('SELECT * FROM admins WHERE id = ?').get(id) as (AdminRow & { password_hash: string }) | undefined
}

/**
 * @description 按姓名取管理员（登录与重名检查用）。已删除的不算数：登录时等同于账号不存在，名字也可以被新管理员复用
 * @param name 登录名
 */
export function getAdminByName(name: string): (AdminRow & { password_hash: string }) | undefined {
  return getDb().prepare("SELECT * FROM admins WHERE name = ? AND status != 'deleted'").get(name) as (AdminRow & { password_hash: string }) | undefined
}
