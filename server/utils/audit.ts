// @description 审计日志：所有管理端写操作自动记录（时间/管理员/操作/对象/IP/身份），供后台审计页签查询
// @see ../quiz-v2-目录树.md；动作名约定：upload_bank / edit_bank / delete_bank / resync_index / upload_pdf / delete_pdf
//   add_link / edit_link / delete_link / create_release / create_key / delete_key / add_admin / edit_admin / delete_admin
//   create_notice / edit_notice / delete_notice / login
//   （密钥原先还有 revoke_key / enable_key 两个动作：吊销 / 启用接口已下线，只有以前的审计记录里才会出现）
// 「身份」这一列（via）区分操作是谁做的：session = 管理员本人在浏览器里登录操作；key = 管理员的 AI 助手凭 AI 密钥操作。
//   列表里凭密钥做的记录，管理员一栏显示成「某某的AI助手」
import { getDb } from './db'
import type { H3Event } from 'h3'

/** 审计日志行 */
export interface AuditRow {
  id: number
  admin_id: string
  /** 操作者的显示名：本人操作是姓名，凭 AI 密钥操作是「姓名的AI助手」 */
  admin_name: string
  action: string
  target: string | null
  ip: string | null
  /** key = 凭 AI 密钥（管理员的 AI 助手）；session 或空 = 本人登录操作 */
  via: 'key' | 'session' | null
  created_at: number
}

/**
 * @description 写一条审计日志
 * @param adminId 操作者 id（凭 AI 密钥操作时是密钥的创建者）
 * @param action 动作名（见文件头约定）
 * @param target 对象描述，如「线性代数_ch一」
 * @param ip 来源 IP
 * @param viaApiKey 这次操作是不是凭 AI 密钥做的（取自 requireAuth 返回的 viaApiKey）；默认 false = 本人登录操作
 */
export function writeAudit(adminId: string, action: string, target: string, ip: string, viaApiKey: boolean = false): void {
  getDb().prepare('INSERT INTO audit_logs(admin_id, action, target, ip, via, created_at) VALUES(?,?,?,?,?,?)')
    .run(adminId, action, target, ip, viaApiKey ? 'key' : 'session', Date.now())
}

/**
 * @description 查询审计日志（关联管理员姓名；可按管理员筛选）
 * @param adminFilter 管理员 id，空则全部
 * @param limit 条数上限，默认 200，新→旧
 */
export function listAudit(adminFilter: string = '', limit = 200): AuditRow[] {
  const db = getDb()
  // 没有这一列之前的老记录 via 为空，按本人操作显示姓名
  const sql = `
    SELECT a.id, a.admin_id,
      CASE WHEN a.via = 'key' THEN m.name || '的AI助手' ELSE m.name END AS admin_name,
      a.action, a.target, a.ip, a.via, a.created_at
    FROM audit_logs a LEFT JOIN admins m ON m.id = a.admin_id
    ${adminFilter ? 'WHERE a.admin_id = ?' : ''}
    ORDER BY a.created_at DESC LIMIT ?
  `
  return (adminFilter ? db.prepare(sql).all(adminFilter, limit) : db.prepare(sql).all(limit)) as AuditRow[]
}

/**
 * @description 从请求取来源 IP（nginx 反代下取 x-forwarded-for 第一段）
 * @param event H3 事件
 */
export function getRequestIp(event: H3Event): string {
  const fwd = getRequestHeader(event, 'x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return getRequestIP(event, { xForwardedFor: true }) || 'unknown'
}
