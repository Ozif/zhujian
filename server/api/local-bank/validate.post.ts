// @description 本地题库校验：浏览器导入前把 JSON 发来复用同一份校验器（不要求登录、不落盘）
// @see ../quiz-v2-目录树.md；本地题库永不入库
// 校验器本身在 shared/utils/bank-validate.ts（后台上传 / 浏览器本地导入 / Android App 本地导入三处共用）
import { validateBankPayload } from '../../../shared/utils/bank-validate'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  if (typeof body?.raw !== 'string') throw createError({ statusCode: 422, statusMessage: '缺少 raw 字段' })
  if (body.raw.length > 4.5 * 1024 * 1024) return { ok: false, errors: ['题库过大，请精简后导入'] }

  let parsed: unknown
  try {
    parsed = JSON.parse(body.raw)
  } catch {
    return { ok: false, errors: ['文件不是合法 JSON'] }
  }
  return validateBankPayload(parsed)
})
