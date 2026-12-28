<script setup lang="ts">
// @description 密钥页签：生成密钥（弹窗里显示一次，点「复制」即关）+ 密钥列表（掩码 / 吊销·启用）+ 本浏览器 WebMCP 用的密钥状态
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 #adm-tab-keys（adm-table + key-mono）
// 每个管理员只看到、只能操作自己创建的密钥；超级管理员看得到全部，列表多一列「所属」标明创建者（接口见 server/api/keys）
// 密钥的用途（2026-12-28 用户要求「WebMCP 一律改为用密钥来使用」）：
//   ① AI 助手带着它直接调站点接口（请求头 Authorization: Bearer sk-…），以创建者身份生效，只读密钥只能调 GET 接口；
//   ② 浏览器里的 WebMCP 管理类工具也凭它——生成后点「复制」的那一下就记到了本浏览器（不做验证；被吊销后工具调用会自动失效），
//      不再用管理员的登录会话。用法与全部可用接口见 /.well-known/webmcp.md
// 密钥明文只显示一次（用户要求）：生成后弹窗里只有密钥和一个「复制」按钮，点完复制弹窗关闭、不再显示
const toast = useToast()
const { isSuper, me } = useAdmin()
const list = ref<any[]>([])
const name = ref('')
const scopes = ref('webmcp:read')
const busy = ref(false)
const freshKey = ref('')
// 刚生成的那把密钥叫什么（点「复制」时要把它一起记下来，密钥页好显示是哪一把）
const freshKeyName = ref('')
const keyModal = ref(false)
// 本浏览器记住的 WebMCP 密钥（记 / 清在 useWebMcp.ts，和工具挂载用的是同一份状态）
const { state: keyState, remember: rememberWebMcpKey, clear: clearWebMcpKey } = useWebMcpKey()

async function load() { list.value = await $fetch('/api/keys') }
onMounted(load)

async function create() {
  if (!name.value.trim()) { toast.push('请填写密钥名称', 'err'); return }
  busy.value = true
  try {
    const res = await $fetch('/api/keys', { method: 'POST', body: { name: name.value, scopes: scopes.value } }) as any
    freshKey.value = res.key
    freshKeyName.value = name.value.trim()
    name.value = ''
    keyModal.value = true
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '生成失败', 'err') }
  finally { busy.value = false }
}
/**
 * 弹窗里唯一的按钮：复制密钥 → 记到本浏览器供 WebMCP 用 → 关弹窗、清掉明文
 * 复制失败时不关弹窗（关了密钥就再也拿不回来了）
 */
async function copyAndClose() {
  const copied = await navigator.clipboard.writeText(freshKey.value).then(() => true).catch(() => false)
  if (!copied) { toast.push('复制失败：请手动选中密钥复制', 'err'); return }
  // 生成这把密钥的就是当前登录的管理员，身份直接取自登录态，不用再向服务器验证
  if (me.value) rememberWebMcpKey(freshKey.value, me.value.name, me.value.role, freshKeyName.value)
  toast.push('已复制。密钥不会再显示，请妥善保存', 'ok')
  keyModal.value = false
  freshKey.value = ''
  freshKeyName.value = ''
}
/** 关掉弹窗（点遮罩 / 右上角）也没复制：明文一并丢掉 */
function onKeyModalToggle(open: boolean) {
  keyModal.value = open
  if (!open) {
    freshKey.value = ''
    freshKeyName.value = ''
  }
}
/** 忘掉本浏览器记住的 WebMCP 密钥（比如换了人用这台电脑） */
function forgetWebMcpKey() {
  clearWebMcpKey()
  toast.push('已清除，管理类工具不再挂出', 'ok')
}
async function toggle(k: any) {
  // 接口有归属校验（不是自己的密钥返回 403），失败要提示，不能点了没反应
  try {
    await $fetch(`/api/keys/${encodeURIComponent(k.id)}`, { method: 'PUT', body: { status: k.status === 'active' ? 'revoked' : 'active' } })
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '操作失败', 'err') }
}
const roleText = computed(() => (keyState.value.role === 'super_admin' ? '超级管理员' : '管理员'))
</script>

<template>
  <section class="adm-pane">
    <div class="c-page-head" style="margin-bottom:var(--gap)">
      <h1 class="c-h1">密钥管理</h1>
      <p class="c-muted c-body">AI 密钥供管理员的 AI 助手调用站点接口（请求头 <code>Authorization: Bearer sk-…</code>），只读密钥只能查询；<b>浏览器里的 WebMCP 管理类工具也一律凭密钥</b>，不用登录会话。明文只在生成时显示一次，用法见 <a href="/.well-known/webmcp.md" target="_blank" rel="noopener">/.well-known/webmcp.md</a>。每个管理员只看到并管理自己创建的密钥<template v-if="isSuper">；你是超级管理员，可以看到全部密钥</template>。</p>
    </div>

    <p class="c-body adm-webmcp-line">
      <b>WebMCP 用的密钥：</b>
      <template v-if="keyState.key">{{ keyState.name }}（{{ roleText }}）的「{{ keyState.keyName }}」，已记在本浏览器<template v-if="keyState.role !== 'super_admin'">（仅超管可用的工具不会挂出）</template>
        <button type="button" class="c-btn c-btn-sm c-btn-line" @click="forgetWebMcpKey">清除</button>
      </template>
      <template v-else>还没有。生成密钥后在弹窗里点「复制」即可，密钥会记到本浏览器；换设备或清掉浏览器数据后重新生成一把</template>
    </p>

    <UiModal :open="keyModal" title="新密钥（只显示这一次）" width="520px" @update:open="onKeyModalToggle">
      <p class="c-body">请点「复制」保管好它。复制的同时会记到本浏览器，供 WebMCP 的管理类工具使用；关掉这个弹窗后密钥不会再显示。</p>
      <code class="key-mono">{{ freshKey }}</code>
      <div class="c-row">
        <button type="button" class="c-btn c-btn-primary" @click="copyAndClose">复制</button>
      </div>
    </UiModal>

    <div class="adm-toolbar">
      <input v-model="name" class="c-input" placeholder="密钥名称，如：题库导入机器人">
      <select v-model="scopes" class="qz-select" style="max-width:140px"><option value="webmcp:read">只读</option><option value="webmcp:rw">读写</option></select>
      <div class="adm-actions">
        <button type="button" class="c-btn c-btn-primary" :disabled="busy" @click="create">
          <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>生成密钥
        </button>
      </div>
    </div>

    <div class="adm-wrap">
      <table class="adm-table">
        <thead><tr><template v-if="isSuper"><th>所属</th></template><th>名称</th><th>密钥</th><th>范围</th><th>状态</th><th></th></tr></thead>
        <tbody>
          <tr v-for="k in list" :key="k.id">
            <td v-if="isSuper">{{ k.admin_name || '（已删除的管理员）' }}</td>
            <td>{{ k.name }}</td>
            <td><code class="key-mono">{{ k.key_preview }}</code></td>
            <td>{{ k.scopes }}</td>
            <td class="key-state" :class="{ 'is-off': k.status !== 'active' }">{{ k.status === 'active' ? '启用' : '已吊销' }}</td>
            <td><button type="button" class="c-btn c-btn-sm" :class="k.status === 'active' ? 'adm-del' : 'c-btn-line'" @click="toggle(k)">{{ k.status === 'active' ? '吊销' : '启用' }}</button></td>
          </tr>
          <tr v-if="!list.length"><td :colspan="isSuper ? 6 : 5" class="c-muted">还没有密钥。</td></tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
