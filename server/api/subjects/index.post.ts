// @description 新建科目（需登录）：{ code 科目码, name 名称, seal 印章字, keywords 文件名关键字数组, intro 一句话简介, sort 排序 }
// @see ../../quiz-v2-目录树.md；校验规则见 server/utils/subjects.ts 的 parseSubjectInput，数据层见 server/utils/db.ts
// 新建后不会自动重排已有题库的归属：题库文件名以这个科目的名称或关键字开头时，点一下后台「同步索引」才会归进来
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const body = (await readBody<Record<string, unknown>>(event)) ?? {}
  const input = parseSubjectInput(body, true)
  if (input instanceof Error) throw createError({ statusCode: 422, statusMessage: input.message })

  const row = createSubject(input.code!, input, auth.id)
  if (row instanceof Error) throw createError({ statusCode: 409, statusMessage: row.message })
  writeAudit(auth.id, 'create_subject', `${row.name}（${row.code}）`, getRequestIp(event), auth.viaApiKey === true)
  return row
})
