// @description 知识点数据层：knowledge_items 表的增删改查（PDF 与链接两类，只做索引；PDF 文件读写走 bank.ts）
// @see ../quiz-v2-目录树.md；用户定稿：知识点只提供 PDF 下载与链接跳转，不做在线查看
import { randomBytes } from 'node:crypto'
import { getDb } from './db'

/** 新建知识点的参数 */
export interface KnowledgeInput {
  subject_code: string
  kind: 'pdf' | 'link'
  title: string
  file_path?: string | null
  url?: string | null
  size_bytes?: number | null
}

/**
 * @description 新建一条知识点记录
 * @param input 字段；id 自动生成
 * @returns 新记录 id
 */
export function createKnowledge(input: KnowledgeInput): string {
  const id = `kn_${randomBytes(6).toString('hex')}`
  getDb().prepare(`
    INSERT INTO knowledge_items(id, subject_code, kind, title, file_path, url, size_bytes, created_at)
    VALUES(?,?,?,?,?,?,?,?)
  `).run(id, input.subject_code, input.kind, input.title, input.file_path ?? null, input.url ?? null, input.size_bytes ?? null, Date.now())
  return id
}

/**
 * @description 更新知识点（仅传需要改的字段）
 * @param id 记录 id
 * @param patch 可改 title / url
 * @returns 成功 true；记录不存在 false
 */
export function updateKnowledge(id: string, patch: Partial<Pick<KnowledgeInput, 'title' | 'url'>>): boolean {
  const result = getDb().prepare(`
    UPDATE knowledge_items SET
      title = COALESCE(?, title),
      url = COALESCE(?, url)
    WHERE id = ?
  `).run(patch.title ?? null, patch.url ?? null, id)
  return result.changes > 0
}

/**
 * @description 删除知识点记录（PDF 文件本身由调用方先删）
 * @param id 记录 id
 * @returns 成功 true
 */
export function deleteKnowledge(id: string): boolean {
  return getDb().prepare('DELETE FROM knowledge_items WHERE id = ?').run(id).changes > 0
}
