// @description APP 检查更新（公开）。已发布的手机 APP（竹简答题 Android 客户端）启动时会硬编码请求这个地址，路径和返回结构都不能改。
//              ?code=本机 APK 的版本号（打包时 manifest.json 里的 versionCode）。
//              返回 { apk, ota }：apk 是最新一版 APP 的信息，ota 是能覆盖本机的最新热更新包（没有就是 null）。
// @see 从旧站 server/api/release/app/latest.get.ts 移植：判定规则不变，只是数据改从 releases 表读（旧站读的是 releases.json）。
//      APP 拿到结果后怎么处理，见 pages_APP/pages_APP/utils/otaUpdater.js（先装热更新包；没有热更新包且 apk 更新才提示装新 apk）
import type { ReleaseRow } from '../../../utils/db.js'

/** 一条带 APP 版本号的发布，加上检查更新要用的几个派生值 */
interface AppRelease {
  row: ReleaseRow
  /** APP 版本号 */
  appCode: number
  /** 热更新包的最低兼容版本号；发布时没填就等于 appCode */
  minApkCode: number
  /** 热更新包的下载地址；这条发布没带热更新包时为 null */
  otaUrl: string | null
}

/** 返回给 APP 的安装包信息 */
interface ApkInfo {
  versionName: string
  versionCode: number
  /** 下载地址；这条发布没带安装包时为 null */
  url: string | null
  size: number
  notes: string
  /** 发布时间，ISO 字符串 */
  date: string
}

/** 返回给 APP 的热更新包信息 */
interface OtaInfo {
  versionCode: number
  minApkCode: number
  url: string
  size: number
  notes: string
}

/** 拼安装包 / 热更新包的下载地址（文件名里可能有中文等字符，要编码） */
function downloadUrl(dir: 'apk' | 'ota', file: string): string {
  return `/api/releases/download/${dir}/${encodeURIComponent(file)}`
}

export default defineEventHandler((event) => {
  // 每次都要问出最新的发布情况，不让浏览器、nginx 或任何中间层缓存这个响应
  setHeader(event, 'Cache-Control', 'no-store')
  const code = Number(getQuery(event).code)
  const rows = getDb().prepare('SELECT * FROM releases').all() as ReleaseRow[]

  // 只看带 APP 版本号的发布（纯网页版本、Windows 版本与手机 APP 无关），并按版本号从大到小排，下面两处「取最新」都靠这个顺序
  const appReleases: AppRelease[] = []
  for (const row of rows) {
    if (row.app_version_code === null) continue
    appReleases.push({
      row,
      appCode: row.app_version_code,
      minApkCode: row.ota_min_apk_code ?? row.app_version_code,
      otaUrl: row.ota_file ? downloadUrl('ota', row.ota_file) : null,
    })
  }
  appReleases.sort((a, b) => b.appCode - a.appCode)

  // 最新一版 APP：排序后的第一条。没带安装包的发布也算（此时 url 为 null，APP 会改为引导用户去发布页）
  const latest = appReleases[0] ?? null

  // 能覆盖本机的最新热更新包：本机版本号不低于它的最低兼容版本号，并且低于热更新包所属的版本号。
  // 列表已经从新到旧排好，碰到的第一条就是最新的
  let ota: AppRelease | null = null
  if (Number.isInteger(code) && code > 0) {
    for (const r of appReleases) {
      if (!r.otaUrl) continue
      if (r.minApkCode <= code && r.appCode > code) {
        ota = r
        break
      }
    }
  }

  // 组装返回值。没有任何带 APP 版本号的发布时，两项都是 null（APP 会显示「已是最新」）
  let apk: ApkInfo | null = null
  if (latest) {
    apk = {
      versionName: latest.row.version,
      versionCode: latest.appCode,
      url: latest.row.apk_file ? downloadUrl('apk', latest.row.apk_file) : null,
      size: latest.row.apk_size ?? 0,
      notes: latest.row.notes_md ?? '',
      date: new Date(latest.row.published_at).toISOString(),
    }
  }

  // （上面挑出来那条一定带热更新包，这里的 ota.otaUrl 判断只是为了让类型收窄成字符串）
  let otaInfo: OtaInfo | null = null
  if (ota && ota.otaUrl) {
    otaInfo = {
      versionCode: ota.appCode,
      minApkCode: ota.minApkCode,
      url: ota.otaUrl,
      size: ota.row.ota_size ?? 0,
      notes: ota.row.notes_md ?? '',
    }
  }

  return { apk, ota: otaInfo }
})
