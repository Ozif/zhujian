<script setup lang="ts">
// @description 发布页签：新建发布表单（发布类型 + 版本号/版本名/更新日志/系统要求/拖拽 apk·exe·wgt）+ 历史版本（pub-history）。仅超管可见
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 #adm-tab-pub
// 2026-12-28 用户要求：发布的不一定是安卓 / Windows 程序，还有网页版本。所以加了「发布类型」三选一，
//   纯网页版本不带安装包、只记版本号与更新日志（对齐旧站后台的「网页版本 / APP 版本」切换）
// 2026-12-28 补上手机 APP 的更新链路（已发布的 Android 客户端靠它检查更新）：「APP 版本号」+ 热更新包（.wgt）+ 热更新的最低兼容版本号，
//   服务端怎么用见 server/api/release/app/latest.get.ts
const toast = useToast()
const list = ref<any[]>([])
const form = reactive({ version: '', version_name: '', notes_md: '', requirements: '', app_version_code: '', ota_min_apk_code: '' })
// 发布类型：web 仅网页版本 / client 仅客户端 / both 网页版本 + 客户端
const kind = ref<'web' | 'client' | 'both'>('web')
// 客户端相关的输入（系统要求、安装包、APP 版本号、热更新包）只在类型含客户端时出现
const withClient = computed(() => kind.value !== 'web')
const kindHint = computed(() => {
  if (kind.value === 'web') return '只记录网页版本的更新，不用传安装包。发布后，发布页会把它显示为「当前网页版本」。'
  if (kind.value === 'client') return '上传 Android（.apk）或 Windows（.exe）安装包，或只传热更新包（.wgt），至少传一个。'
  return '网页版本与客户端一起发布：记为「当前网页版本」，同时提供安装包下载。'
})
const apk = ref<File | null>(null)
const exe = ref<File | null>(null)
const ota = ref<File | null>(null)
const busy = ref(false)
const dragOver = ref<'apk' | 'exe' | 'ota' | null>(null)

async function load() { list.value = await $fetch('/api/releases') }
onMounted(load)

function pick(e: DragEvent | Event, which: 'apk' | 'exe' | 'ota') {
  const f = 'dataTransfer' in e ? e.dataTransfer?.files?.[0] : (e.target as HTMLInputElement).files?.[0]
  if (f) {
    if (which === 'apk') apk.value = f
    else if (which === 'exe') exe.value = f
    else ota.value = f
  }
  dragOver.value = null
}
async function submit() {
  // 先在浏览器里挡一道，省得传了大文件才被接口拒绝
  const appCode = Number(form.app_version_code)
  if (withClient.value && !apk.value && !exe.value && !ota.value) { toast.push('客户端版本至少要上传一个安装包或热更新包', 'err'); return }
  // 传了 APK 或热更新包，就必须填 APP 版本号：手机 APP 靠它和自己比较，判断有没有新版本
  if (withClient.value && (apk.value || ota.value) && !(Number.isInteger(appCode) && appCode > 0)) {
    toast.push('上传了 APK 或热更新包时，「APP 版本号」必须填正整数', 'err'); return
  }
  // 热更新的最低兼容版本号可以不填；填了必须比 APP 版本号小，否则没有任何手机能用上这个包
  const minCode = Number(form.ota_min_apk_code)
  if (ota.value && form.ota_min_apk_code && !(Number.isInteger(minCode) && minCode > 0 && minCode < appCode)) {
    toast.push('「热更新最低兼容的 APP 版本号」必须是小于 APP 版本号的正整数', 'err'); return
  }
  busy.value = true
  try {
    const fd = new FormData()
    for (const k of Object.keys(form)) fd.append(k, (form as any)[k])
    fd.append('has_web', kind.value === 'web' || kind.value === 'both' ? '1' : '0')
    if (apk.value) fd.append('apk', apk.value)
    if (exe.value) fd.append('exe', exe.value)
    if (ota.value) fd.append('ota', ota.value)
    await $fetch('/api/releases', { method: 'POST', body: fd })
    toast.push('已发布', 'ok')
    Object.assign(form, { version: '', version_name: '', notes_md: '', requirements: '', app_version_code: '', ota_min_apk_code: '' })
    apk.value = null; exe.value = null; ota.value = null
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '发布失败', 'err') }
  finally { busy.value = false }
}
const fmtSize = (n: number | null) => n ? (n / 1048576).toFixed(1) + ' MB' : ''
const fmtDate = (s: number) => new Date(s).toLocaleDateString('zh-CN')

/** 这条发布有没有给用户手动下载的安装包（APK 或 EXE 任一） */
function hasPackage(r: any): boolean {
  return !!(r.apk_file || r.exe_file)
}

/** 平台标签：看「是否含网页版本」和「有没有安装包」两件事 */
function platformLabel(r: any): string {
  if (r.has_web && hasPackage(r)) return '网页 + 客户端'
  if (r.has_web) return '网页版本'
  return '客户端'
}

/** 历史版本每条记录的下载链接：有哪个文件就给哪个。热更新包也列出来，方便管理员自己取用 */
function downloadLinks(r: any): Array<{ label: string; href: string }> {
  const links: Array<{ label: string; href: string }> = []
  if (r.apk_file) links.push({ label: 'APK', href: `/api/releases/download/apk/${r.apk_file}` })
  if (r.exe_file) links.push({ label: 'Windows', href: `/api/releases/download/exe/${r.exe_file}` })
  if (r.ota_file) links.push({ label: '热更新包', href: `/api/releases/download/ota/${r.ota_file}` })
  return links
}
</script>

<template>
  <section class="adm-pane">
    <div class="c-page-head" style="margin-bottom:var(--gap)">
      <h1 class="c-h1">发布管理</h1>
      <p class="c-muted c-body">发布网页版本，或 Android / Windows 客户端版本；只有超级管理员可以发布。</p>
    </div>
    <div class="pub-grid">
      <!-- 新建发布 -->
      <section class="c-card">
        <h2 class="c-h3">新建发布</h2>
        <form class="adm-form" @submit.prevent="submit">
          <div class="c-field">
            <span class="c-label">发布类型</span>
            <div class="adm-tabs pub-kind" role="tablist" aria-label="发布类型">
              <button type="button" role="tab" :aria-selected="kind === 'web'" @click="kind = 'web'">网页版本</button>
              <button type="button" role="tab" :aria-selected="kind === 'client'" @click="kind = 'client'">客户端</button>
              <button type="button" role="tab" :aria-selected="kind === 'both'" @click="kind = 'both'">网页 + 客户端</button>
            </div>
            <span class="c-micro c-muted">{{ kindHint }}</span>
          </div>
          <label class="c-field"><span class="c-label">版本号（x.y.z）</span><input v-model="form.version" class="c-input" placeholder="0.1.2" required></label>
          <label class="c-field"><span class="c-label">版本名（可选）</span><input v-model="form.version_name" class="c-input" placeholder="削简"></label>
          <label class="c-field"><span class="c-label">更新日志（Markdown）</span><textarea v-model="form.notes_md" class="c-input" rows="6" /></label>
          <label v-if="withClient" class="c-field"><span class="c-label">系统要求</span><input v-model="form.requirements" class="c-input" placeholder="Android 8.0+ / Windows 10 1903+"></label>
          <label v-if="withClient" class="c-field"><span class="c-label">安装包 APK</span>
            <span class="adm-upzone dropzone" :class="{ 'is-drag': dragOver === 'apk' }" @dragover.prevent="dragOver = 'apk'" @dragleave="dragOver = null" @drop.prevent="pick($event, 'apk')">
              <svg class="c-icon" aria-hidden="true"><use href="#i-upload" /></svg>
              <span>APK：{{ apk ? apk.name : '拖拽 .apk 到这里，或点击选择' }}</span>
              <input class="c-sr" type="file" accept=".apk" @change="pick($event, 'apk')">
            </span>
          </label>
          <div v-if="withClient" class="c-field">
            <span class="c-label">APP 版本号（传了 APK 或热更新包时必填）</span>
            <input v-model="form.app_version_code" class="c-input" inputmode="numeric" placeholder="打包时 manifest.json 里的 versionCode，如 105">
            <span class="c-micro c-muted">手机 APP 拿它和自己比较，判断有没有新版本。每次发新版都要比上一版大</span>
          </div>
          <label v-if="withClient" class="c-field"><span class="c-label">热更新包 WGT（可选）</span>
            <span class="adm-upzone dropzone" :class="{ 'is-drag': dragOver === 'ota' }" @dragover.prevent="dragOver = 'ota'" @dragleave="dragOver = null" @drop.prevent="pick($event, 'ota')">
              <svg class="c-icon" aria-hidden="true"><use href="#i-upload" /></svg>
              <span>WGT：{{ ota ? ota.name : '拖拽 .wgt 到这里，或点击选择' }}</span>
              <input class="c-sr" type="file" accept=".wgt" @change="pick($event, 'ota')">
            </span>
            <span class="c-micro c-muted">没改原生配置（权限、模块）的小版本用它：APP 启动时自己下载安装，不用重装。它属于上面填的 APP 版本号</span>
          </label>
          <label v-if="withClient" class="c-field"><span class="c-label">热更新最低兼容的 APP 版本号（可选）</span><input v-model="form.ota_min_apk_code" class="c-input" inputmode="numeric" placeholder="不填 = 只给本版本的 APK 用">
            <span class="c-micro c-muted">想让老版本的 APK 也吃到这个热更新包就填它的版本号（必须小于 APP 版本号）</span>
          </label>
          <label v-if="withClient" class="c-field"><span class="c-label">安装包 EXE（可选）</span>
            <span class="adm-upzone dropzone" :class="{ 'is-drag': dragOver === 'exe' }" @dragover.prevent="dragOver = 'exe'" @dragleave="dragOver = null" @drop.prevent="pick($event, 'exe')">
              <svg class="c-icon" aria-hidden="true"><use href="#i-upload" /></svg>
              <span>EXE：{{ exe ? exe.name : '拖拽 .exe 到这里，或点击选择' }}</span>
              <input class="c-sr" type="file" accept=".exe" @change="pick($event, 'exe')">
            </span>
          </label>
          <div class="c-row"><button type="submit" class="c-btn c-btn-primary" :disabled="busy">{{ busy ? '发布中…' : '发布' }}</button></div>
        </form>
      </section>

      <!-- 历史版本 -->
      <section class="c-card">
        <h2 class="c-h3">历史版本</h2>
        <ol class="pub-history">
          <li v-for="r in list" :key="r.id">
            <div class="pub-hist-head">
              <b>v{{ r.version }}<template v-if="r.version_name"> · {{ r.version_name }}</template> <span class="c-chip">{{ platformLabel(r) }}</span></b>
              <span class="c-micro c-muted">{{ fmtDate(r.published_at) }}<template v-if="r.app_version_code"> · APP 版本号 {{ r.app_version_code }}</template><template v-if="r.apk_size"> · APK {{ fmtSize(r.apk_size) }}</template><template v-if="r.exe_size"> · EXE {{ fmtSize(r.exe_size) }}</template></span>
            </div>
            <div class="c-body c-muted pub-notes" v-html="renderMarkdown(r.notes_md || '（无更新说明）')" />
            <dl v-if="r.apk_sha256 || r.requirements" class="pub-specs">
              <div v-if="r.requirements"><dt>系统要求</dt><dd>{{ r.requirements }}</dd></div>
              <div v-if="r.apk_sha256"><dt>SHA-256</dt><dd><code>{{ r.apk_sha256.slice(0, 8) }}…{{ r.apk_sha256.slice(-6) }}</code></dd></div>
            </dl>
            <p v-if="downloadLinks(r).length" class="pub-hist-dl">
              <template v-for="(link, i) in downloadLinks(r)" :key="link.href">
                <span v-if="i"> · </span><a :href="link.href">{{ link.label }}</a>
              </template>
            </p>
            <p v-else-if="r.has_web" class="pub-hist-dl c-muted">网页版本已上线，打开本站就是最新版。</p>
            <p v-else class="pub-hist-dl c-muted">这条只带热更新包：已安装的 APP 启动时会自动更新，不用手动下载。</p>
          </li>
        </ol>
        <p v-if="!list.length" class="c-body c-muted">还没有发布记录。</p>
      </section>
    </div>
  </section>
</template>
