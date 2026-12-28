// @description 添加知识链接（管理员）：标题 + URL（对应移动稿「添加链接」表单）
// @see ../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const body = await readBody(event)
  const title = String(body?.title ?? '').trim()
  const url = String(body?.url ?? '').trim()
  const subject = String(body?.subject ?? '')
  if (!title) throw createError({ statusCode: 422, statusMessage: '标题不能为空' })
  if (!/^https?:\/\/\S+$/i.test(url)) throw createError({ statusCode: 422, statusMessage: '链接需以 http:// 或 https:// 开头' })
  if (!getDb().prepare('SELECT 1 FROM subjects WHERE code = ?').get(subject)) throw createError({ statusCode: 422, statusMessage: '科目不存在' })

  const id = createKnowledge({ subject_code: subject, kind: 'link', title, url })
  writeAudit(auth.id, 'add_link', title, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, id }
})
