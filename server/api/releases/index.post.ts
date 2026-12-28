// @description 新建发布（仅超管）：版本号/版本名/更新日志 + 发布类型（has_web：是否含网页版本）+ apk/exe 文件（multipart）
// 发布不一定带安装包：网页版本只记版本号与更新日志；客户端版本至少要有一个安装包
// @see ../quiz-v2-目录树.md
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export default defineEventHandler(async (event) => {
  const auth = requireSuperAdmin(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const form = await readMultipartFormData(event)
  const field = (k: string) => form?.find(f => f.name === k)?.data.toString('utf-8') ?? ''
  const version = field('version').trim()
  const versionName = field('version_name').trim()
  const notes = field('notes_md')
  const requirements = field('requirements')
  // 表单里的发布类型：网页 / 客户端 / 网页 + 客户端。前两种信息里只有「是否含网页版本」需要入库，有没有客户端看有没有安装包就知道
  const hasWeb = field('has_web') === '1'
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw createError({ statusCode: 422, statusMessage: '版本号需为 x.y.z 格式' })

  // 文件落 data/release/{apk|exe}/；sha256 写进 releases 表供前端展示
  const save = (name: string, dir: string): { file: string; sha256: string; size: number } | null => {
    const f = form?.find(x => x.name === name)
    if (!f || !f.data.length) return null
    const safe = (f.filename ?? name).replace(/[\\/:*?"<>|]/g, '_')
    const abs = join(DATA_ROOT, 'release', dir, safe)
    mkdirSync(abs.slice(0, abs.lastIndexOf('\\')), { recursive: true })
    writeFileSync(abs, f.data)
    return { file: safe, sha256: createHash('sha256').update(f.data).digest('hex'), size: f.data.length }
  }
  const apk = save('apk', 'apk')
  const exe = save('exe', 'exe')
  if (!hasWeb && !apk && !exe) throw createError({ statusCode: 422, statusMessage: '客户端版本至少要上传一个安装包；只发网页版本请把发布类型选成「网页版本」' })

  const id = `rel_${version}`
  getDb().prepare(`
    INSERT OR REPLACE INTO releases(id, version, version_name, notes_md, apk_file, apk_sha256, apk_size, exe_file, exe_sha256, exe_size, has_web, requirements, published_by, published_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(id, version, versionName, notes, apk?.file ?? null, apk?.sha256 ?? null, apk?.size ?? null,
    exe?.file ?? null, exe?.sha256 ?? null, exe?.size ?? null, hasWeb ? 1 : 0, requirements, auth.id, Date.now())

  writeAudit(auth.id, 'create_release', version, getRequestIp(event))
  return { ok: true, id }
})
