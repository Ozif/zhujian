// @description 安装包下载（公开）：/api/releases/download/{apk|exe|ota}/文件名 → data/release/对应目录/文件名
//              apk = Android 安装包，exe = Windows 安装包，ota = APP 的热更新包（.wgt，APP 检查更新后按接口给的地址来这里下载）
// @see ../quiz-v2-目录树.md
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** 目录名 → 这个目录只允许放什么后缀的文件。后缀和目录对不上的请求直接拒绝 */
const EXT_OF_DIR: Record<string, string> = { apk: '.apk', exe: '.exe', ota: '.wgt' }

export default defineEventHandler(async (event) => {
  const segs = getRouterParam(event, 'path') ?? ''
  // 只允许 release 下的 apk/ exe/ ota/ 子目录，且文件名里不含路径分隔符
  if (!/^(apk|exe|ota)[/\\][^/\\]+$/i.test(segs)) throw createError({ statusCode: 400, statusMessage: '路径非法' })
  const [dir, file] = segs.split(/[/\\]/)
  if (!file.toLowerCase().endsWith(EXT_OF_DIR[dir.toLowerCase()])) throw createError({ statusCode: 400, statusMessage: '文件类型与目录不匹配' })

  const abs = join(DATA_ROOT, 'release', segs)
  const buf = await readFile(abs).catch(() => null)
  if (!buf) throw createError({ statusCode: 404, statusMessage: '文件不存在' })

  const lower = file.toLowerCase()
  let contentType = 'application/octet-stream'
  if (lower.endsWith('.apk')) contentType = 'application/vnd.android.package-archive'
  if (lower.endsWith('.wgt')) contentType = 'application/zip'
  setHeader(event, 'Content-Type', contentType)
  // 文件名可能含中文（后台上传时只替换了路径分隔符等非法字符）。Node 不允许响应头里出现中文（会直接报错），
  // 所以按 RFC 6266 的写法：filename 给一个纯 ASCII 的兜底名，再用 filename* 给 UTF-8 编码的真实文件名
  const asciiName = file.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'")
  setHeader(event, 'Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file)}`)
  return buf
})
