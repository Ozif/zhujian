// @description 站点地图的数据来源：固定页面 + 有内容的科目页。科目页的地址来自数据库——有题库 / 有资料的科目才列进来，
//              lastmod 取该科目最近一次更新（题库看 updated_at，知识点资料看 created_at）
// @see ../quiz-v2-目录树.md；由 server/api/__sitemap__/urls.get.ts 交给 @nuxtjs/sitemap 汇总
import { getDb } from './db'

/** 一条站点地图记录：loc 是站内路径（不含域名），其余都是可选的补充信息 */
export interface SitemapEntry {
  loc: string
  /** ISO 8601 时间，最近一次实质更新 */
  lastmod?: string
  /** 更新频率，只是给爬虫的提示 */
  changefreq?: 'daily' | 'weekly' | 'monthly'
  /** 相对其他页面的重要程度 0～1 */
  priority?: number
}

/**
 * @description 列出所有应该被搜索引擎收录的页面
 * @returns 固定页面在前，科目页按科目顺序排在后面；没有任何内容的科目页不会出现
 * @see server/utils/db.ts 的 getDb()
 */
export function listSitemapEntries(): SitemapEntry[] {
  const db = getDb()

  // 每个科目在每种模式下的题库数与最近更新时间（mode 为 quiz / recite）
  const bankRows = db.prepare(`
    SELECT subject_code, mode, COUNT(id) AS bank_count, MAX(updated_at) AS last_updated
    FROM banks GROUP BY subject_code, mode
  `).all() as Array<{ subject_code: string; mode: string; bank_count: number; last_updated: number }>
  // 每个科目的知识点资料数与最近添加时间
  const knowledgeRows = db.prepare(`
    SELECT subject_code, COUNT(id) AS bank_count, MAX(created_at) AS last_updated
    FROM knowledge_items GROUP BY subject_code
  `).all() as Array<{ subject_code: string; bank_count: number; last_updated: number }>
  // 科目的显示顺序：沿用学习页的排序（sort 越小越靠前）
  const subjects = db.prepare('SELECT code FROM subjects ORDER BY sort').all() as Array<{ code: string }>

  const entries: SitemapEntry[] = [
    { loc: '/', changefreq: 'weekly', priority: 1 },
    { loc: '/hub', changefreq: 'daily', priority: 0.9 },
    { loc: '/release', changefreq: 'weekly', priority: 0.6 },
  ]

  for (const s of subjects) {
    for (const mode of ['quiz', 'recite']) {
      const row = bankRows.find(r => r.subject_code === s.code && r.mode === mode)
      if (!row || row.bank_count === 0) continue
      entries.push({
        loc: `/${mode}/${encodeURIComponent(s.code)}`,
        lastmod: new Date(row.last_updated).toISOString(),
        changefreq: 'daily',
        priority: 0.8,
      })
    }
    const knowledge = knowledgeRows.find(r => r.subject_code === s.code)
    if (knowledge && knowledge.bank_count > 0) {
      entries.push({
        loc: `/knowledge/${encodeURIComponent(s.code)}`,
        lastmod: new Date(knowledge.last_updated).toISOString(),
        changefreq: 'weekly',
        priority: 0.7,
      })
    }
  }

  return entries
}
