// @description 上传知识点 PDF（管理员）：multipart → 校验 .pdf 与大小 → 落盘 → 写 knowledge_items → 审计
// @see ../quiz-v2-目录树.md；用户定稿仅收 PDF，其他格式拒绝
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const form = await readMultipartFormData(event)
  const file = form?.find(f => f.name === 'file')
  const subject = String(form?.find(f => f.name === 'subject')?.data.toString('utf-8') ?? '')
  if (!file) throw createError({ statusCode: 422, statusMessage: '缺少文件' })
  if (!/\.pdf$/i.test(file.filename ?? '')) throw createError({ statusCode: 422, statusMessage: '仅支持 PDF 文件' })
  if (file.data.length > 50 * 1024 * 1024) throw createError({ statusCode: 413, statusMessage: 'PDF 超过 50MB 限制' })
  if (!getDb().prepare('SELECT 1 FROM subjects WHERE code = ?').get(subject)) throw createError({ statusCode: 422, statusMessage: '科目不存在' })

  // 先写文件，后写索引；索引失败则删文件
  const saved = await saveKnowledgePdf(subject, file.filename as string, file.data)
  if (saved instanceof Error) throw createError({ statusCode: 500, statusMessage: saved.message })

  const title = (file.filename as string).replace(/\.pdf$/i, '')
  const id = createKnowledge({ subject_code: subject, kind: 'pdf', title, file_path: saved.filePath, size_bytes: saved.size })

  writeAudit(auth.id, 'upload_pdf', title, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, id }
})
