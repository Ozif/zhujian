// @description 新建发布（仅超管）：版本号/版本名/更新日志 + 发布类型（has_web：是否含网页版本）+ apk / exe / ota 文件（multipart）
// 发布不一定带安装包：网页版本只记版本号与更新日志；客户端版本至少要有一个安装包或热更新包。
// APP 版本号（app_version_code）是手机 APP 判断「有没有新版本」的依据，传了 apk 或热更新包（ota）就必须填；
// 热更新包属于这一版的 APP 版本号，ota_min_apk_code 是它能装的最低 APP 版本号（不填 = 只给这一版的 apk 用）
// @see ../quiz-v2-目录树.md；APP 端怎么用这些字段见 server/api/release/app/latest.get.ts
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

  // 表单里有没有带上某个文件（只看有没有，不落盘——文件要等下面的校验全部通过才写）
  const hasFile = (name: string) => form?.some(x => x.name === name && x.data.length > 0) ?? false
  const hasApk = hasFile('apk')
  const hasExe = hasFile('exe')
  const hasOta = hasFile('ota')
  if (!hasWeb && !hasApk && !hasExe && !hasOta) throw createError({ statusCode: 422, statusMessage: '客户端版本至少要上传一个安装包；只发网页版本请把发布类型选成「网页版本」' })

  // APP 版本号：传了 apk 或热更新包就必须是正整数（打包时 manifest.json 里的 versionCode）；都没传时这一版与手机 APP 无关，存 null
  const appVersionCode = Number(field('app_version_code'))
  if ((hasApk || hasOta) && !(Number.isInteger(appVersionCode) && appVersionCode > 0)) {
    throw createError({ statusCode: 422, statusMessage: '上传了 APK 或热更新包时，「APP 版本号」必须填正整数（打包时 manifest.json 里的 versionCode）' })
  }

  // 热更新包的最低兼容版本号：不填 = 这一步的 APP 版本号（只给这一版的 apk 用）；
  // 填了必须比 APP 版本号小，否则没有任何手机能同时满足「不低于它」又「低于 APP 版本号」，这个包永远不会被用到
  let otaMinApkCode = appVersionCode
  if (hasOta && field('ota_min_apk_code').trim()) {
    otaMinApkCode = Number(field('ota_min_apk_code'))
    if (!(Number.isInteger(otaMinApkCode) && otaMinApkCode > 0 && otaMinApkCode < appVersionCode)) {
      throw createError({ statusCode: 422, statusMessage: '「热更新最低兼容的 APP 版本号」必须是小于 APP 版本号的正整数' })
    }
  }

  // 文件的后缀先全部验一遍：免得第一个文件已经写进目录、第二个却因为后缀不对被拒绝，留下没人引用的孤儿文件。
  // EXT_OF 是表单字段名 → 这个字段只允许的文件后缀
  const EXT_OF: Record<string, string> = { apk: '.apk', exe: '.exe', ota: '.wgt' }
  for (const name of Object.keys(EXT_OF)) {
    const f = form?.find(x => x.name === name)
    if (f && f.data.length && !(f.filename ?? '').toLowerCase().endsWith(EXT_OF[name])) {
      throw createError({ statusCode: 422, statusMessage: `文件「${f.filename}」不是 ${EXT_OF[name]} 文件` })
    }
  }

  // 校验全部通过，文件落 data/release/{apk|exe|ota}/；sha256 写进 releases 表供前端展示。
  // 建目录要用 path.join 拼完整目录名：不能对 abs 做 lastIndexOf('\\') 截取，Linux 上路径分隔符是 /，那样会截出错、在错误的路径上建目录
  const save = (name: string, dir: string): { file: string; sha256: string; size: number } | null => {
    const f = form?.find(x => x.name === name)
    if (!f || !f.data.length) return null
    const safe = (f.filename ?? name).replace(/[\\/:*?"<>|]/g, '_')
    const abs = join(DATA_ROOT, 'release', dir, safe)
    mkdirSync(join(DATA_ROOT, 'release', dir), { recursive: true })
    writeFileSync(abs, f.data)
    return { file: safe, sha256: createHash('sha256').update(f.data).digest('hex'), size: f.data.length }
  }
  const apk = save('apk', 'apk')
  const exe = save('exe', 'exe')
  const ota = save('ota', 'ota')

  const id = `rel_${version}`
  getDb().prepare(`
    INSERT OR REPLACE INTO releases(id, version, version_name, notes_md, apk_file, apk_sha256, apk_size, exe_file, exe_sha256, exe_size,
      app_version_code, ota_file, ota_sha256, ota_size, ota_min_apk_code, has_web, requirements, published_by, published_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(id, version, versionName, notes,
    apk?.file ?? null, apk?.sha256 ?? null, apk?.size ?? null,
    exe?.file ?? null, exe?.sha256 ?? null, exe?.size ?? null,
    apk || ota ? appVersionCode : null,
    ota?.file ?? null, ota?.sha256 ?? null, ota?.size ?? null, ota ? otaMinApkCode : null,
    hasWeb ? 1 : 0, requirements, auth.id, Date.now())

  writeAudit(auth.id, 'create_release', version, getRequestIp(event), auth.viaApiKey === true)
  return { ok: true, id }
})
