<script setup lang="ts">
// @description 审计页签：按管理员筛选 + 操作日志表（时间/管理员/操作/对象/IP）。「管理员」一栏里，凭 AI 密钥做的操作显示为「某某的AI助手」
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 #adm-tab-audit
const { isSuper, me } = useAdmin()
const admins = ref<any[]>([])
const filter = ref('')
const list = ref<any[]>([])

const ACTION_LABEL: Record<string, string> = {
  login: '登录', upload_bank: '上传题库', edit_bank: '编辑题库', delete_bank: '删除题库', resync_index: '同步索引',
  upload_pdf: '上传 PDF', delete_pdf: '删除 PDF', add_link: '添加链接', edit_link: '编辑链接', delete_link: '删除链接',
  // 密钥现在只有「生成 / 删除」。revoke_key / enable_key（吊销 / 启用）的接口已经下线，留在这里是为了让以前的审计记录仍能显示中文
  create_release: '发布版本', create_key: '生成密钥', delete_key: '删除密钥', revoke_key: '吊销密钥', enable_key: '启用密钥',
  add_admin: '添加管理员', edit_admin: '编辑管理员', delete_admin: '删除管理员',
  create_notice: '新建公告', edit_notice: '编辑公告', delete_notice: '删除公告',
  create_subject: '新建科目', edit_subject: '编辑科目', delete_subject: '删除科目',
}

async function load() { list.value = await $fetch('/api/audit', { query: filter.value ? { admin: filter.value } : {} }) }
async function loadAdmins() { if (isSuper.value) admins.value = await $fetch('/api/admins') }
watch(filter, load)
onMounted(() => { load(); loadAdmins() })

const fmt = (ts: number) => new Date(ts).toLocaleString('zh-CN', { hour12: false })
</script>

<template>
  <section class="adm-pane">
    <div class="c-page-head" style="margin-bottom:var(--gap)">
      <h1 class="c-h1">审计日志</h1>
    </div>
    <div class="adm-toolbar">
      <label class="c-field"><span class="c-label">按管理员筛选</span>
        <select v-model="filter" class="qz-select" aria-label="按管理员筛选">
          <option value="">全部管理员</option>
          <option v-for="a in (isSuper ? admins : (me ? [me] : []))" :key="a.id" :value="a.id">{{ a.name }}</option>
        </select>
      </label>
    </div>
    <div class="adm-wrap">
      <table class="adm-table">
        <thead><tr><th>时间</th><th>管理员</th><th>操作</th><th>对象</th><th>IP</th></tr></thead>
        <tbody>
          <tr v-for="r in list" :key="r.id">
            <td>{{ fmt(r.created_at) }}</td><td>{{ r.admin_name }}</td>
            <td>{{ ACTION_LABEL[r.action] || r.action }}</td><td>{{ r.target }}</td><td class="c-muted">{{ r.ip }}</td>
          </tr>
          <tr v-if="!list.length"><td colspan="5" class="c-muted">暂无记录。</td></tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
