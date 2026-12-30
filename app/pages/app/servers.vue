<script setup lang="ts">
import type { AppServer, RemoteSubject } from '~/composables/useAppServers'
// @description 服务器管理页（仅 App，/app/servers）：添加多台服务器（地址 + App 密钥）、测试连接、编辑、删除
// @see ../../composables/useAppServers.ts（列表与跨域请求）、../../../server/middleware/app-key.ts（服务端的密钥校验）
// 2026-12-30 用户定：不做密钥管理，服务器 env 里配一个全局密钥即可；App 端在每台服务器上填同一个密钥。
// 交互沿用用户对后台的偏好：新建 / 编辑走「工具栏按钮 + 弹窗」；删除弹确认并写明影响。
// 网站构建里不打包这一页：nuxt.config.ts 的 pages:extend 把 /app/* 从路由表里摘掉了（routeRules 再 302 回首页）。
// 下面这句只是双保险——万一哪天有人把它加回路由表，也不会在网站里露出一个没有数据的页面
if (!__APP_BUILD__) {
  await navigateTo('/', { redirectCode: 302 })
}

// 页面标题（App 构建下 usePageSeo 只设标题；网站构建不打包这一页）
usePageSeo({ title: '服务器', description: '管理题库与公告的来源服务器' })

const toast = useToast()
const { servers, add, update, remove, byId } = useAppServers()

// ---- 添加 / 编辑弹窗 ----
const dialog = ref(false)
const form = reactive<{ id: string; name: string; url: string; key: string }>({ id: '', name: '', url: '', key: '' })
// 密钥输入框是否显示明文
const showKey = ref(false)
// 弹窗里「测试连接」的结果（测的是表单里当前填的内容，不必先保存）
const formTest = ref<{ status: 'testing' | 'ok' | 'err'; message: string } | null>(null)

function openDialog(id: string) {
  const s = id ? byId(id) : null
  Object.assign(form, { id, name: s?.name ?? '', url: s?.url ?? '', key: s?.key ?? '' })
  showKey.value = false
  formTest.value = null
  dialog.value = true
}

const normalizedUrl = computed(() => normalizeServerUrl(form.url))
const urlValid = computed(() => isValidServerUrl(normalizedUrl.value))
const isInsecure = computed(() => urlValid.value && normalizedUrl.value.startsWith('http://'))
const canSubmit = computed(() => !!form.name.trim() && urlValid.value && !!form.key.trim())

function submit() {
  if (!canSubmit.value) return
  if (form.id) {
    update(form.id, { name: form.name.trim(), url: normalizedUrl.value, key: form.key.trim() })
    toast.push('已保存', 'ok')
  } else {
    add({ name: form.name.trim(), url: normalizedUrl.value, key: form.key.trim() })
    toast.push('已添加服务器', 'ok')
  }
  dialog.value = false
}

// ---- 测试连接：拉一次科目列表（公开接口里最轻的一个），能回来说明地址对、密钥对、跨域放行 ----
const testState = reactive<Record<string, { status: 'testing' | 'ok' | 'err'; message: string }>>({})

async function runTest(server: AppServer): Promise<{ status: 'ok' | 'err'; message: string }> {
  const list = await appFetch<RemoteSubject[]>(server, '/api/subjects')
  if (list instanceof Error) return { status: 'err', message: list.message }
  return { status: 'ok', message: `连接正常，共 ${Array.isArray(list) ? list.length : 0} 个科目` }
}

async function testSaved(s: AppServer) {
  testState[s.id] = { status: 'testing', message: '正在连接…' }
  testState[s.id] = await runTest(s)
}

async function testForm() {
  if (!urlValid.value || !form.key.trim()) {
    formTest.value = { status: 'err', message: '先填好服务器地址和 App 密钥' }
    return
  }
  formTest.value = { status: 'testing', message: '正在连接…' }
  formTest.value = await runTest({ id: '', name: form.name, url: normalizedUrl.value, key: form.key.trim(), addedAt: 0 })
}

// ---- 删除确认：从这台服务器导入的题库保留在本机 ----
const deleteTarget = ref<string | null>(null)
function confirmDelete() {
  const id = deleteTarget.value
  deleteTarget.value = null
  if (!id) return
  remove(id)
  toast.push('已删除服务器', 'ok')
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('zh-CN')
}
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="服务器管理">
    <div class="c-wrap">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <span aria-current="page">服务器</span>
      </nav>

      <div class="gf-chapter">
        <span class="gf-seal" data-kind="zhu" style="--size:40px">肆</span>
        <h1 class="c-h1">服务器</h1>
        <p class="c-muted">已添加 {{ servers.length }} 台。题库可以从这些服务器下载，首页公告是它们的公告合在一起。</p>
      </div>

      <div class="c-row servers-toolbar">
        <button type="button" class="c-btn c-btn-primary" @click="openDialog('')">
          <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>添加服务器
        </button>
      </div>

      <p v-if="!servers.length" class="c-body c-muted servers-empty">
        还没有服务器。点「添加服务器」，填服务器地址和 App 密钥（与管理员放在服务器环境变量里的那一个相同）。
      </p>
      <div v-else class="c-stack servers-list c-reveal" style="--gap:12px">
        <div v-for="s in servers" :key="s.id" class="c-card servers-item">
          <div class="servers-item-text">
            <b class="c-h3">{{ s.name }}</b>
            <span class="c-micro c-muted">{{ s.url }} · {{ fmtDate(s.addedAt) }} 添加</span>
            <span v-if="testState[s.id]" class="c-micro servers-test" :class="'is-' + testState[s.id]!.status">{{ testState[s.id]!.message }}</span>
          </div>
          <div class="servers-item-ops">
            <button type="button" class="c-btn c-btn-line c-btn-sm" :disabled="testState[s.id]?.status === 'testing'" @click="testSaved(s)">测试连接</button>
            <button type="button" class="c-btn c-btn-line c-btn-sm" @click="openDialog(s.id)">编辑</button>
            <button type="button" class="c-btn c-btn-line c-btn-sm servers-danger" @click="deleteTarget = s.id">删除</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 添加 / 编辑 -->
    <UiModal v-model:open="dialog" :title="form.id ? '编辑服务器' : '添加服务器'" width="480px">
      <label class="c-field">
        <span class="c-label">名称</span>
        <input v-model="form.name" class="c-input" placeholder="如：学校服务器" @keydown.enter.prevent="submit">
      </label>
      <label class="c-field">
        <span class="c-label">服务器地址</span>
        <input v-model="form.url" class="c-input" placeholder="https://quiz.ozif.codes" inputmode="url" @keydown.enter.prevent="submit">
        <span v-if="form.url && !urlValid" class="c-micro servers-test is-err">地址格式不对，要像 https://example.com 这样</span>
        <span v-else-if="isInsecure" class="c-micro c-muted">http 地址不加密，App 密钥会明文传输，建议用 https</span>
      </label>
      <label class="c-field">
        <span class="c-label">App 密钥</span>
        <input v-model="form.key" class="c-input" :type="showKey ? 'text' : 'password'" autocomplete="off" placeholder="与服务端 NUXT_APP_KEY 相同" @keydown.enter.prevent="submit">
      </label>
      <div class="c-row" style="--gap:10px">
        <button type="button" class="c-btn c-btn-line c-btn-sm" @click="showKey = !showKey">{{ showKey ? '隐藏密钥' : '显示密钥' }}</button>
        <button type="button" class="c-btn c-btn-line c-btn-sm" :disabled="formTest?.status === 'testing'" @click="testForm">测试连接</button>
        <span v-if="formTest" class="c-micro servers-test" :class="'is-' + formTest.status">{{ formTest.message }}</span>
      </div>
      <p class="c-micro c-muted">密钥只保存在这台设备上。同一台服务器的网页版不需要密钥，只有 App 访问时要。</p>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="dialog = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" :disabled="!canSubmit" @click="submit">{{ form.id ? '保存' : '添加' }}</button>
      </template>
    </UiModal>

    <!-- 删除：导入过的题库保留 -->
    <UiModal :open="!!deleteTarget" title="删除服务器" width="460px" @update:open="v => { if (!v) deleteTarget = null }">
      <p class="c-body">将从列表里移除「{{ byId(deleteTarget ?? '')?.name ?? '' }}」，之后不能再从它导入题库，也不再拉取它的公告。</p>
      <p class="c-body c-muted">已经导入到本机的题库会保留，不受影响。</p>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="deleteTarget = null">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="confirmDelete">删除</button>
      </template>
    </UiModal>
  </section>
</template>

<style scoped>
.servers-toolbar {
  margin-bottom: 16px;
}
.servers-empty {
  padding: 16px 0;
}
.servers-item {
  display: flex;
  align-items: center;
  gap: 12px;
}
.servers-item-text {
  flex: 1;
  min-width: 0;
  display: block;
}
.servers-item-text .c-h3 {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* .c-micro 自带大写变换，地址与日期保持原样 */
.servers-item-text .c-micro {
  text-transform: none;
  overflow-wrap: anywhere;
}
.servers-item-ops {
  flex: none;
  display: flex;
  gap: 6px;
}
.servers-test {
  display: block;
  margin-top: 2px;
}
.servers-test.is-ok {
  color: var(--accent);
}
.servers-test.is-err {
  color: var(--accent-hover);
}
.servers-danger {
  color: var(--accent-hover);
}
@media (max-width: 768px) {
  .servers-item {
    flex-direction: column;
    align-items: stretch;
  }
  .servers-item-ops > * {
    flex: 1;
  }
}
</style>
