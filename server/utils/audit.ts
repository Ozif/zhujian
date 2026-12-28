// @description 审计日志：所有管理端写操作自动记录（时间/管理员/操作/对象/IP），供后台审计页签查询
// @see ../quiz-v2-目录树.md；动作名约定：upload_bank / edit_bank / delete_bank / resync_index / upload_pdf / delete_pdf
//   add_link / edit_link / delete_link / create_release / create_key / revoke_key / enable_key / add_admin / edit_admin / delete_admin / login
import { getDb } from './db'
import type { H3Event } from 'h3'

/** 审计日志行 */
export interface AuditRow {
  id: number
  admin_id: string
  admin_name: string
  action: string
  target: string | null
  ip: string | null
  created_at: number
}

/**
 * @description 写一条审计日志
 * @param adminId 操作者 id
 * @param action 动作名（见文件头约定）
 * @param target 对象描述，如「线性代数_ch一」
 * @param ip 来源 IP
 */
export function writeAudit(adminId: string, action: string, target: string, ip: string): void {
  getDb().prepare('INSERT INTO audit_logs(admin_id, action, target, ip, created_at) VALUES(?,?,?,?,?)')
    .run(adminId, action, target, ip, Date.now())
}

/**
 * @description 查询审计日志（关联管理员姓名；可按管理员筛选）
 * @param adminFilter 管理员 id，空则全部
 * @param limit 条数上限，默认 200，新→旧
 */
export function listAudit(adminFilter: string = '', limit = 200): AuditRow[] {
  const db = getDb()
  const sql = `
    SELECT a.id, a.admin_id, m.name AS admin_name, a.action, a.target, a.ip, a.created_at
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
