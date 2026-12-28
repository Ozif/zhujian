// @description 安装包下载（公开）：/api/releases/download/apk/xxx.apk → data/release/apk/xxx.apk
// @see ../quiz-v2-目录树.md
import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

export default defineEventHandler(async (event) => {
  const segs = getRouterParam(event, 'path') ?? ''
  // 只允许 release 下的 apk/ 或 exe/ 子目录，且文件名不含路径分隔符
  if (!/^(apk|exe)[/\\][^/\\]+$/i.test(segs)) throw createError({ statusCode: 400, statusMessage: '路径非法' })
  const abs = join(DATA_ROOT, 'release', segs)
  const buf = await readFile(abs).catch(() => null)
  if (!buf) throw createError({ statusCode: 404, statusMessage: '文件不存在' })

  setHeader(event, 'Content-Type', segs.endsWith('.apk') ? 'application/vnd.android.package-archive' : 'application/octet-stream')
  setHeader(event, 'Content-Disposition', `attachment; filename="${basename(segs)}"`)
  return buf
})
