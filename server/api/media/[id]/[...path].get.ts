// @description 题库图片服务：/api/media/{bankId}/{path} → data/{mode}/{img 子目录}/ 下的图片（防路径穿越，MIME 白名单）
// @see ../../../quiz-v2-目录树.md；旧站题库的 titleImg/answerImg/analysisImg 路径形如 img/xxx.png，相对于题库所在目录
// 题库文件平铺在 data/quiz|recite/，图片在 data/quiz|recite/img/ 下
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.bmp': 'image/bmp', '.ico': 'image/x-icon',
}

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  const rel = getRouterParam(event, 'path') ?? ''

  // 题库 id → mode（quiz|recite）；图片就在 data/{mode}/ 下
  const parsed = parseBankId(decodeURIComponent(id))
  if (parsed instanceof Error) throw createError({ statusCode: 400, statusMessage: parsed.message })
  const mode = parsed.mode
  if (mode !== 'quiz' && mode !== 'recite') throw createError({ statusCode: 400, statusMessage: '路径非法' })

  // 相对路径只允许 img/ 下的文件，且不含 ..
  const clean = decodeURIComponent(rel).replace(/^\/+/, '')
  if (!/^img\/[^/]+$/i.test(clean) || clean.includes('..')) throw createError({ statusCode: 400, statusMessage: '路径非法' })

  const ext = extname(clean).toLowerCase()
  if (!MIME[ext]) throw createError({ statusCode: 415, statusMessage: '不支持的图片类型' })

  const abs = join(DATA_ROOT, mode, clean)
  const buf = await readFile(abs).catch(() => null)
  if (!buf) throw createError({ statusCode: 404, statusMessage: '图片不存在' })

  setHeader(event, 'Content-Type', MIME[ext])
  // 7 天缓存（2026-12-28 用户要求「各种图片全部上 7 天缓存」）。题图按内容寻址不会改名，后台换图后旧缓存最多留 7 天
  setHeader(event, 'Cache-Control', 'public, max-age=604800')
  return buf
})
