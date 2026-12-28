// @description 编辑公告（需登录）：传了哪个字段改哪个——{ content 正文, sort 排序, enabled 是否启用 }
// @see ../../../quiz-v2-目录树.md
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  const id = getRouterParam(event, 'id') ?? ''

  const body = (await readBody<Record<string, unknown>>(event)) ?? {}
  const input: NoticeInput = {}
  if (body.content !== undefined) {
    const content = typeof body.content === 'string' ? body.content.trim() : ''
    if (!content) throw createError({ statusCode: 422, statusMessage: '公告内容不能为空' })
    if (content.length > NOTICE_MAX_LENGTH) throw createError({ statusCode: 422, statusMessage: `公告最多 ${NOTICE_MAX_LENGTH} 个字` })
    input.content = content
  }
  if (body.sort !== undefined) {
    const sort = Number(body.sort)
    if (!Number.isInteger(sort) || sort < 0 || sort > 9999) throw createError({ statusCode: 422, statusMessage: '排序需是 0～9999 的整数' })
    input.sort = sort
  }
  // 前端可能传 true / false，也可能传 1 / 0
  if (body.enabled !== undefined) input.enabled = body.enabled === true || body.enabled === 1
  if (Object.keys(input).length === 0) throw createError({ statusCode: 422, statusMessage: '没有要修改的内容' })

  const row = updateNotice(id, input)
  if (!row) throw createError({ statusCode: 404, statusMessage: '公告不存在' })
  writeAudit(auth.id, 'edit_notice', row.content, getRequestIp(event), auth.viaApiKey === true)
  return row
})
