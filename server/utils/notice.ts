// @description 首页公告的数据层：公告存在 SQLite 的 notices 表里，后台可增删改、排序、停用；首页只显示启用中的（跑马灯）
// @see ../quiz-v2-目录树.md；接口在 server/api/notices*
import { getDb } from './db'

/** 公告一行 */
export interface NoticeRow {
  id: string
  content: string
  /** 越小越靠前 */
  sort: number
  /** 1 启用 / 0 停用 */
  enabled: number
  created_at: number
  updated_at: number
}

/** 公告正文长度上限（按字符数）。跑马灯一次只显示一条的一截，太长了没人看得完 */
export const NOTICE_MAX_LENGTH = 200

/** 新建 / 编辑公告时接口收到的字段 */
export interface NoticeInput {
  content?: string
  sort?: number
  enabled?: boolean
}

/**
 * @description 公告列表
 * @param onlyEnabled true 只取启用中的（首页用）；false 全部（后台用）
 * @returns 按 sort、创建时间排序
 */
export function listNotices(onlyEnabled: boolean): NoticeRow[] {
  const db = getDb()
  if (onlyEnabled) {
    return db.prepare('SELECT * FROM notices WHERE enabled = 1 ORDER BY sort, created_at').all() as NoticeRow[]
  }
  return db.prepare('SELECT * FROM notices ORDER BY sort, created_at').all() as NoticeRow[]
}

/**
 * @description 取单条公告
 * @param id 公告 id
 * @returns 公告行，不存在返回 undefined
 */
export function getNotice(id: string): NoticeRow | undefined {
  return getDb().prepare('SELECT * FROM notices WHERE id = ?').get(id) as NoticeRow | undefined
}

/**
 * @description 新建公告
 * @param content 正文
 * @param sort 排序
 * @returns 新建的那一行
 */
export function createNotice(content: string, sort: number): NoticeRow {
  const id = `ntc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  const now = Date.now()
  getDb().prepare('INSERT INTO notices(id, content, sort, enabled, created_at, updated_at) VALUES(?,?,?,1,?,?)').run(id, content, sort, now, now)
  return { id, content, sort, enabled: 1, created_at: now, updated_at: now }
}

/**
 * @description 编辑公告：传了哪个字段就改哪个
 * @param id 公告 id
 * @param input 要改的字段
 * @returns 改完的那一行；公告不存在返回 undefined
 */
export function updateNotice(id: string, input: NoticeInput): NoticeRow | undefined {
  const current = getNotice(id)
  if (!current) return undefined
  const content = input.content ?? current.content
  const sort = input.sort ?? current.sort
  const enabled = input.enabled === undefined ? current.enabled : (input.enabled ? 1 : 0)
  getDb().prepare('UPDATE notices SET content = ?, sort = ?, enabled = ?, updated_at = ? WHERE id = ?')
    .run(content, sort, enabled, Date.now(), id)
  return getNotice(id)
}

/**
 * @description 删除公告
 * @param id 公告 id
 * @returns 是否真的删了一条
 */
export function deleteNotice(id: string): boolean {
  return getDb().prepare('DELETE FROM notices WHERE id = ?').run(id).changes > 0
}
