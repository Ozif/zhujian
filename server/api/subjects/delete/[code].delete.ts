// @description 删除科目（需登录）：连同该科目名下的题库（索引 + JSON 文件）、知识点（记录 + PDF 文件）一并删除，不可逆
// @see ../../../quiz-v2-目录树.md
// 用户要求（2026-12-28）：删科目时科目下的题库也一并删除。前端会先弹确认框、把将删除的数量说清楚，管理员确认后才调这里
// 顺序沿用单条删除的约定：先在一个事务里删掉索引行（banks / knowledge_items / subjects）→ 再删文件。
//   文件删失败不影响接口结果（索引已经干净，残留的文件下次「同步索引」也认不出科目、不会再被索引），失败的路径列在返回里
import { promises as fsp } from 'node:fs'
import { join } from 'node:path'

export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  const code = getRouterParam(event, 'code') ?? ''

  const current = getSubjectForAdmin(code)
  if (!current) throw createError({ statusCode: 404, statusMessage: '科目不存在' })
  const result = deleteSubjectCascade(code)
  if (result instanceof Error) throw createError({ statusCode: 404, statusMessage: result.message })

  // 题库 JSON 与知识点 PDF
  const failedFiles: string[] = []
  for (const b of result.banks) {
    const err = await deleteBankJson(b.file_path)
    if (err) failedFiles.push(b.file_path)
  }
  for (const k of result.knowledge) {
    if (k.kind !== 'pdf' || !k.file_path) continue
    const err = await deleteKnowledgePdf(k.file_path)
    if (err) failedFiles.push(k.file_path)
  }
  // 科目的知识点目录空了就一并删掉；里面还有别的文件（非本站索引的）就留着
  try { await fsp.rmdir(join(DATA_ROOT, 'knowledge', code)) } catch {}

  writeAudit(auth.id, 'delete_subject', `${current.name}（${current.code}），连带删除 ${result.banks.length} 套题库、${result.knowledge.length} 份资料`, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, banks: result.banks.length, knowledge: result.knowledge.length, failedFiles }
})
