<script setup lang="ts">
// @description 版本发布页（公开）：横幅（当前网页 / 客户端版本）+ 最新版本卡（打开网页版 / 下载 / 系统要求 / SHA-256）+ 历史版本列表
// @see ../../quiz-v2-目录树.md；DOM 平移自 PC 稿 page-publish（pub-banner / pub-grid / pub-specs / pub-history）
// 2026-12-28 用户要求：发布的不一定是安卓 / Windows 程序，还有网页版本。所以每条发布带平台标签；
//   「当前网页版本」= 最新一条含网页版本的发布，对齐旧站发布页顶部的 webVersion
interface Release {
  id: string
  version: string
  version_name: string | null
  notes_md: string | null
  requirements: string | null
  apk_file: string | null
  apk_sha256: string | null
  apk_size: number | null
  exe_file: string | null
  exe_sha256: string | null
  exe_size: number | null
  /** APP 的整数版本号（manifest.json 的 versionCode）；只发网页版本或 Windows 版本时为 null */
  app_version_code: number | null
  /** APP 的热更新包（.wgt）文件名。热更新由 APP 自己下载安装，发布页不把它当手动下载项 */
  ota_file: string | null
  ota_sha256: string | null
  ota_size: number | null
  ota_min_apk_code: number | null
  /** 1 = 这条发布包含网页版本，0 = 只有客户端 */
  has_web: number
  published_at: number
}
const { data } = await useFetch<Release[]>('/api/releases', { key: 'releases' })
const list = computed(() => data.value ?? [])
const latest = computed(() => list.value[0])
// 列表是新→旧，所以第一条符合条件的即「当前」
const webVersion = computed(() => list.value.find(r => r.has_web)?.version ?? '')
const clientVersion = computed(() => list.value.find(r => r.apk_file || r.exe_file)?.version ?? '')

/** 这条发布有没有安装包（APK 或 EXE 任一） */
function hasPackage(r: Release): boolean {
  return !!(r.apk_file || r.exe_file)
}

/** 平台标签：看「是否含网页版本」和「有没有安装包」两件事 */
function platformLabel(r: Release): string {
  if (r.has_web && hasPackage(r)) return '网页 + 客户端'
  if (r.has_web) return '网页版本'
  return '客户端'
}

function fmtSize(n: number | null): string {
  if (!n) return ''
  // 不足 1MB 的包按 KB 显示，否则四舍五入后成了「0 MB」
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB'
  return (n / 1048576).toFixed(0) + ' MB'
}
function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('zh-CN')
}
function shortSha(s: string | null): string {
  if (!s) return '—'
  return `${s.slice(0, 4)}…${s.slice(-4)}`
}

usePageSeo({
  title: '版本发布',
  description: () => {
    const parts: string[] = []
    if (webVersion.value) parts.push(`当前网页版本 v${webVersion.value}`)
    if (clientVersion.value) parts.push(`客户端 v${clientVersion.value}`)
    const versions = parts.length > 0 ? `${parts.join('，')}，` : ''
    return `竹简学习台版本发布：${versions}提供网页版与 Android / Windows 客户端的下载、系统要求与更新日志。`
  },
  breadcrumbs: [{ name: '首页', path: '/' }, { name: '发布' }],
})
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="发布">
    <div class="c-wrap">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <span aria-current="page">发布</span>
      </nav>

      <div class="pub-banner" style="padding:calc(var(--gap)*2) 0;margin-bottom:clamp(40px,7vw,72px)">
        <div class="pub-banner-bg" aria-hidden="true" />
        <div class="pub-banner-veil" aria-hidden="true" />
        <div class="c-wrap" style="padding:0">
          <div class="gf-chapter" style="margin-bottom:0">
            <span class="gf-seal" data-kind="zhu" style="--size:40px">伍</span>
            <h1 class="c-h1">版本发布</h1>
            <p class="c-muted">竹简学习台 · 网页版与 Android / Windows 客户端</p>
            <p v-if="webVersion || clientVersion" class="pub-current">
              <template v-if="webVersion">当前网页版本 <b>v{{ webVersion }}</b></template>
              <template v-if="webVersion && clientVersion"> · </template>
              <template v-if="clientVersion">当前客户端 <b>v{{ clientVersion }}</b></template>
            </p>
          </div>
        </div>
      </div>

      <p v-if="!latest" class="c-body c-muted">还没有发布版本</p>
      <div v-else class="pub-grid">
        <!-- 最新版本卡 -->
        <div class="c-card c-reveal">
          <p class="c-micro">最新版本 · 稳定版 · {{ platformLabel(latest) }}</p>
          <h2 class="c-h2">v{{ latest.version }}<template v-if="latest.version_name"> · 「{{ latest.version_name }}」</template></h2>
          <p class="c-body c-muted">
            发布于 {{ fmtDate(latest.published_at) }}
            <template v-if="latest.apk_size"> · APK 约 {{ fmtSize(latest.apk_size) }}</template>
            <template v-if="latest.exe_size"> · Windows 包约 {{ fmtSize(latest.exe_size) }}</template>
          </p>
          <div class="c-row" style="margin-top:var(--gap)">
            <!-- 网页版本就是本站：有安装包时它是次按钮，没有安装包时它是主按钮 -->
            <a v-if="latest.has_web" class="c-btn" :class="hasPackage(latest) ? 'c-btn-line' : 'c-btn-primary'" href="/">
              <svg class="c-icon" aria-hidden="true"><use href="#i-link" /></svg>打开网页版
            </a>
            <a v-if="latest.apk_file" class="c-btn c-btn-primary" :href="`/api/releases/download/apk/${latest.apk_file}`">
              <svg class="c-icon" aria-hidden="true"><use href="#i-download" /></svg>Android APK
            </a>
            <a v-if="latest.exe_file" class="c-btn c-btn-line" :href="`/api/releases/download/exe/${latest.exe_file}`">
              <svg class="c-icon" aria-hidden="true"><use href="#i-download" /></svg>Windows 安装包
            </a>
          </div>
          <div v-if="latest.notes_md" class="pub-notes c-body" style="margin-top:var(--gap)" v-html="renderMarkdown(latest.notes_md)" />
          <dl v-if="latest.requirements || latest.apk_sha256 || latest.exe_sha256" class="pub-specs">
            <div v-if="latest.requirements"><dt>系统要求</dt><dd>{{ latest.requirements }}</dd></div>
            <div v-if="latest.apk_sha256"><dt>SHA-256（APK）</dt><dd><code>{{ shortSha(latest.apk_sha256) }}</code></dd></div>
            <div v-if="latest.exe_sha256"><dt>SHA-256（EXE）</dt><dd><code>{{ shortSha(latest.exe_sha256) }}</code></dd></div>
          </dl>
          <div v-if="hasPackage(latest)" class="pub-verify c-micro c-muted">
            <svg class="c-icon" aria-hidden="true"><use href="#i-check" /></svg>
            安装包经管理员签名发布，下载后可比对 SHA-256 校验完整性；应用不上传任何练习数据。
          </div>
        </div>

        <!-- 历史版本 -->
        <div class="c-card c-reveal">
          <h3 class="c-h3">历史版本</h3>
          <ol class="pub-history">
            <li v-for="r in list" :key="r.id">
              <div class="pub-hist-head">
                <b>v{{ r.version }}<template v-if="r.version_name"> · {{ r.version_name }}</template> <span class="c-chip">{{ platformLabel(r) }}</span></b>
                <span class="c-micro c-muted">{{ fmtDate(r.published_at) }}</span>
              </div>
              <div class="c-body c-muted pub-notes" v-html="renderMarkdown(r.notes_md || '（无更新说明）')" />
              <p v-if="hasPackage(r)" class="pub-hist-dl">
                <a v-if="r.apk_file" :href="`/api/releases/download/apk/${r.apk_file}`">APK</a>
                <template v-if="r.apk_file && r.exe_file"> · </template>
                <a v-if="r.exe_file" :href="`/api/releases/download/exe/${r.exe_file}`">Windows</a>
              </p>
              <!-- 只带热更新包、没有安装包也没有网页版本的发布：没有给人手动下载的东西 -->
              <p v-else-if="!r.has_web" class="pub-hist-dl c-muted">这条是热更新：已安装的 APP 启动时会自动更新。</p>
            </li>
          </ol>
        </div>
      </div>
    </div>
  </section>
</template>
