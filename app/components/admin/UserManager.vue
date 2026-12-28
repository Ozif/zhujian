<script setup lang="ts">
// @description 用户页签：当前管理员工作证卡（adm-idcard）+ 管理员列表（仅超管）
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 #adm-tab-users
const { me, isSuper } = useAdmin()
const toast = useToast()
const list = ref<any[]>([])
const editorOpen = ref(false)
const editing = ref<any | null>(null)

async function load() { if (isSuper.value) list.value = await $fetch('/api/admins') }
onMounted(load)

const roleLabel = (r: string) => r === 'super_admin' ? '超级管理员' : '管理员'
const fmt = (ts: number | null) => ts ? new Date(ts).toLocaleString('zh-CN', { hour12: false }) : '从未'

async function remove(a: any) {
  // 删除是不可恢复的，而且会把该管理员名下的密钥全部吊销（接口是软删除，见 server/api/admins/[id].delete.ts），确认框里要说清楚
  if (!confirm(`删除管理员「${a.name}」？\n删除后该账号无法登录，名下密钥全部吊销，且无法恢复。`)) return
  await $fetch(`/api/admins/${encodeURIComponent(a.id)}`, { method: 'DELETE' })
  toast.push('已删除', 'ok')
  await load()
}
async function toggleStatus(a: any) {
  await $fetch(`/api/admins/${encodeURIComponent(a.id)}`, { method: 'PUT', body: { status: a.status === 'active' ? 'disabled' : 'active' } })
  await load()
}
</script>

<template>
  <section class="adm-pane">
    <div class="c-page-head" style="margin-bottom:var(--gap)">
      <h1 class="c-h1">我的信息</h1>
    </div>
    <!-- 工作证卡 -->
    <div v-if="me" class="adm-idcard">
      <div class="adm-idcard-seal"><span class="gf-seal" data-kind="zhu" style="--size:56px">{{ me.name.slice(0, 1) }}</span></div>
      <div class="adm-idcard-body">
        <p class="c-micro c-muted">管理员工作证</p>
        <h2 class="c-h2">{{ me.name }}</h2>
        <p class="c-body c-muted">{{ roleLabel(me.role) }}</p>
      </div>
    </div>

    <!-- 管理员列表（仅超管） -->
    <template v-if="isSuper">
      <div class="c-page-head" style="margin-top:32px;margin-bottom:var(--gap)">
        <h2 class="c-h3">管理员列表</h2>
        <button type="button" class="c-btn c-btn-primary c-btn-sm" @click="editing = null; editorOpen = true">
          <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>添加管理员
        </button>
      </div>
      <div class="adm-wrap">
        <table class="adm-table">
          <thead><tr><th>姓名</th><th>角色</th><th>状态</th><th>最近登录</th><th></th></tr></thead>
          <tbody id="adm-admin-rows">
            <tr v-for="a in list" :key="a.id">
              <td>{{ a.name }} <span v-if="a.id === me?.id" class="c-chip">我</span></td>
              <td>{{ roleLabel(a.role) }}</td>
              <td class="key-state" :class="{ 'is-off': a.status !== 'active' }">{{ a.status === 'active' ? '启用' : '已停用' }}</td>
              <td>{{ fmt(a.last_login_at) }}</td>
              <td class="adm-row-actions">
                <button type="button" class="c-btn c-btn-line c-btn-sm" @click="editing = a; editorOpen = true">编辑</button>
                <button type="button" class="c-btn c-btn-line c-btn-sm" @click="toggleStatus(a)">{{ a.status === 'active' ? '停用' : '启用' }}</button>
                <button type="button" class="c-btn c-btn-sm adm-del" :disabled="a.id === me?.id" @click="remove(a)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <AdminFormModal v-model:open="editorOpen" :admin="editing" @saved="load" />
    </template>
  </section>
</template>
