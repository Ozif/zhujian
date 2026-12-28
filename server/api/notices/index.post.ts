// @description 新建公告（需登录）：{ content 正文, sort 排序（可选，默认 0，越小越靠前） }
// @see ../../quiz-v2-目录树.md；数据层与长度上限见 server/utils/notice.ts
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const body = (await readBody<Record<string, unknown>>(event)) ?? {}
  const content = typeof body.content === 'string' ? body.content.trim() : ''
  if (!content) throw createError({ statusCode: 422, statusMessage: '公告内容不能为空' })
  if (content.length > NOTICE_MAX_LENGTH) throw createError({ statusCode: 422, statusMessage: `公告最多 ${NOTICE_MAX_LENGTH} 个字` })
  const sort = Number(body.sort ?? 0)
  if (!Number.isInteger(sort) || sort < 0 || sort > 9999) throw createError({ statusCode: 422, statusMessage: '排序需是 0～9999 的整数' })

  const row = createNotice(content, sort)
  writeAudit(auth.id, 'create_notice', content, getRequestIp(event), auth.viaApiKey === true)
  return row
})
