// @description 编辑科目（需登录）：{ name 名称, seal 印章字, keywords 文件名关键字数组, intro 一句话简介, sort 排序 }，传了哪个改哪个
// @see ../../../quiz-v2-目录树.md；科目码不可改（题库 id 与知识点目录都引用它），所以路径参数就是它
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  const code = getRouterParam(event, 'code') ?? ''

  const body = (await readBody<Record<string, unknown>>(event)) ?? {}
  const current = getSubjectForAdmin(code)
  if (!current) throw createError({ statusCode: 404, statusMessage: '科目不存在' })

  // 传了哪个字段就校验哪个；没传的沿用当前值
  const merged: Record<string, unknown> = {
    name: body.name ?? current.name,
    seal: body.seal ?? current.seal,
    keywords: body.keywords ?? current.keywords,
    intro: body.intro ?? current.desc,
    sort: body.sort ?? current.sort,
  }
  if (Object.keys(body).length === 0) throw createError({ statusCode: 422, statusMessage: '没有要修改的内容' })
  const input = parseSubjectInput(merged, false)
  if (input instanceof Error) throw createError({ statusCode: 422, statusMessage: input.message })

  const row = updateSubject(code, input)
  if (row instanceof Error) throw createError({ statusCode: 404, statusMessage: row.message })
  writeAudit(auth.id, 'edit_subject', `${row.name}（${row.code}）`, getRequestIp(event), auth.viaApiKey === true)
  return row
})
