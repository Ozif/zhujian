<script setup lang="ts">
// @description 公告页签：新建 / 编辑公告的表单 + 公告列表（内容、排序、启用开关）。所有登录的管理员都可以管理
// @see ../../../quiz-v2-目录树.md；数据层与长度上限在 server/utils/notice.ts；首页的展示见 components/home/HomeNotice.vue
// 公告显示在首页 hero 里（胶囊形、从右往左滚动），多条按「排序」从小到大连成一条；停用的不显示
const toast = useToast()
const list = ref<any[]>([])
// 正在编辑的那一条 id；为空表示是在新建
const editingId = ref('')
const form = reactive({ content: '', sort: 0 })
const busy = ref(false)

async function load() { list.value = await $fetch('/api/notices/list') }
onMounted(load)

/** 「新建」按钮 / 某一条的「编辑」：把内容填进表单 */
function startEdit(n?: any) {
  editingId.value = n?.id ?? ''
  form.content = n?.content ?? ''
  form.sort = n?.sort ?? 0
}
/** 前端先拦一道，省得明显不合格的内容也发到接口 */
function validate(): boolean {
  if (!form.content.trim()) { toast.push('请填写公告内容', 'err'); return false }
  if (form.content.trim().length > 200) { toast.push('公告最多 200 个字', 'err'); return false }
  if (!Number.isInteger(Number(form.sort)) || Number(form.sort) < 0) { toast.push('排序需是不小于 0 的整数', 'err'); return false }
  return true
}
async function submit() {
  if (!validate()) return
  busy.value = true
  try {
    if (editingId.value) {
      await $fetch(`/api/notices/put/${encodeURIComponent(editingId.value)}`, { method: 'PUT', body: { content: form.content.trim(), sort: Number(form.sort) } })
      toast.push('已保存修改', 'ok')
    } else {
      await $fetch('/api/notices', { method: 'POST', body: { content: form.content.trim(), sort: Number(form.sort) } })
      toast.push('已新建公告', 'ok')
    }
    startEdit()
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '保存失败', 'err') }
  finally { busy.value = false }
}
async function toggle(n: any) {
  try {
    await $fetch(`/api/notices/put/${encodeURIComponent(n.id)}`, { method: 'PUT', body: { enabled: n.enabled !== 1 } })
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '操作失败', 'err') }
}
async function remove(n: any) {
  if (!confirm(`删除这条公告？\n\n${n.content}`)) return
  try {
    await $fetch(`/api/notices/delete/${encodeURIComponent(n.id)}`, { method: 'DELETE' })
    if (editingId.value === n.id) startEdit()
    toast.push('已删除', 'ok')
    await load()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '删除失败', 'err') }
}
const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('zh-CN')
</script>

<template>
  <section class="adm-pane">
    <div class="c-page-head" style="margin-bottom:var(--gap)">
      <h1 class="c-h1">公告管理</h1>
      <p class="c-muted c-body">公告显示在首页导语下方，胶囊形、从右往左滚动；多条按排序连成一条，停用的不显示。单条最多 200 个字。</p>
    </div>
    <div class="pub-grid">
      <!-- 新建 / 编辑 -->
      <section class="c-card">
        <h2 class="c-h3">{{ editingId ? '编辑公告' : '新建公告' }}</h2>
        <form class="adm-form" @submit.prevent="submit">
          <label class="c-field"><span class="c-label">公告内容</span><textarea v-model="form.content" class="c-input" rows="3" maxlength="200" placeholder="如：网页版本更新，数据正在同步，可能存在不稳定，请多包涵！" /></label>
          <label class="c-field"><span class="c-label">排序（越小越靠前）</span><input v-model.number="form.sort" class="c-input" type="number" min="0" max="9999" step="1">
            <span class="c-micro c-muted">数字相同的话，先建的排在前面</span>
          </label>
          <div class="c-row">
            <button type="submit" class="c-btn c-btn-primary" :disabled="busy">{{ busy ? '保存中…' : (editingId ? '保存修改' : '新建公告') }}</button>
            <button v-if="editingId" type="button" class="c-btn c-btn-line" @click="startEdit()">取消编辑</button>
          </div>
        </form>
      </section>

      <!-- 列表 -->
      <section class="c-card">
        <h2 class="c-h3">全部公告</h2>
        <ol class="adm-notice-list">
          <li v-for="n in list" :key="n.id" :class="{ 'is-off': n.enabled !== 1 }">
            <div class="adm-notice-main">
              <p class="adm-notice-content">{{ n.content }}</p>
              <p class="c-micro c-muted">排序 {{ n.sort }} · {{ fmtDate(n.updated_at) }} 更新<template v-if="n.enabled !== 1"> · 已停用</template></p>
            </div>
            <div class="adm-notice-actions">
              <button type="button" class="c-btn c-btn-sm" :class="n.enabled === 1 ? 'c-btn-line' : 'c-btn-primary'" @click="toggle(n)">{{ n.enabled === 1 ? '停用' : '启用' }}</button>
              <button type="button" class="c-btn c-btn-sm c-btn-line" @click="startEdit(n)">编辑</button>
              <button type="button" class="c-btn c-btn-sm adm-del" @click="remove(n)">删除</button>
            </div>
          </li>
        </ol>
        <p v-if="!list.length" class="c-body c-muted">还没有公告，首页不显示公告栏。</p>
      </section>
    </div>
  </section>
</template>
