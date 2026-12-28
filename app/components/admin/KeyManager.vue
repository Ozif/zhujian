<script setup lang="ts">
// @description 密钥页签：生成密钥 + 密钥列表（掩码 / 吊销·启用）。明文只在生成时显示一次
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 #adm-tab-keys（adm-table + key-mono）
// 每个管理员只看到、只能操作自己创建的密钥；超级管理员看得到全部，列表多一列「所属」标明创建者（接口见 server/api/keys）
// 密钥的用途：管理员的 AI 助手带着它（请求头 Authorization: Bearer sk-…）直接调站点接口，以创建者身份生效；
//   只读密钥只能调 GET 接口。用法与全部可用接口见 /.well-known/webmcp.md
const toast = useToast()
const { isSuper } = useAdmin()
const list = ref<any[]>([])
const name = ref('')
const scopes = ref('webmcp:read')
const busy = ref(false)
const freshKey = ref('')

async function load() { list.value = await $fetch('/api/keys') }
onMounted(load)

async function create() {
  if (!name.value.trim()) { toast.push('请填写密钥名称', 'err'); return }
  busy.value = true
  try {
    const res = await $fetch('/api/keys', { method: 'POST', body: { name: name.value, scopes: scopes.value } }) as any
    freshKey.value = res.key
    name.value = ''
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '生成失败', 'err') }
  finally { busy.value = false }
}
async function toggle(k: any) {
  // 接口有归属校验（不是自己的密钥返回 403），失败要提示，不能点了没反应
  try {
    await $fetch(`/api/keys/${encodeURIComponent(k.id)}`, { method: 'PUT', body: { status: k.status === 'active' ? 'revoked' : 'active' } })
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '操作失败', 'err') }
}
async function copyKey() { await navigator.clipboard.writeText(freshKey.value).catch(() => null); toast.push('已复制', 'ok') }
</script>

<template>
  <section class="adm-pane">
    <div class="c-page-head" style="margin-bottom:var(--gap)">
      <h1 class="c-h1">密钥管理</h1>
      <p class="c-muted c-body">AI 密钥供管理员的 AI 助手调用站点接口（请求头 <code>Authorization: Bearer sk-…</code>），只读密钥只能查询；明文只在生成时显示一次，用法见 <a href="/.well-known/webmcp.md" target="_blank" rel="noopener">/.well-known/webmcp.md</a>。每个管理员只看到并管理自己创建的密钥<template v-if="isSuper">；你是超级管理员，可以看到全部密钥</template>。</p>
    </div>

    <div v-if="freshKey" class="c-card adm-report">
      <b class="c-h3">新密钥（只显示这一次，请立即保存）</b>
      <code class="key-mono">{{ freshKey }}</code>
      <div class="c-row">
        <button type="button" class="c-btn c-btn-line c-btn-sm" @click="copyKey">复制</button>
        <button type="button" class="c-btn c-btn-line c-btn-sm" @click="freshKey = ''">我已保存</button>
      </div>
    </div>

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
