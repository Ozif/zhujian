<script setup lang="ts">
// @description 添加/编辑管理员弹窗：姓名 / 密码 / 角色；编辑时可留空密码表示不改
// @see ../../../quiz-v2-目录树.md
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ admin: any | null }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()
const form = reactive({ name: '', password: '', role: 'admin', status: 'active' })

watch(open, (v) => {
  if (!v) return
  Object.assign(form, props.admin ? { name: props.admin.name, password: '', role: props.admin.role, status: props.admin.status } : { name: '', password: '', role: 'admin', status: 'active' })
})

async function submit() {
  try {
    const body: any = { name: form.name, role: form.role }
    if (form.password) body.password = form.password
    if (props.admin) {
      await $fetch(`/api/admins/${encodeURIComponent(props.admin.id)}`, { method: 'PUT', body })
    } else {
      if (!form.password) { toast.push('新管理员必须设置密码', 'err'); return }
      await $fetch('/api/admins', { method: 'POST', body })
    }
    toast.push(props.admin ? '已保存' : '已添加', 'ok')
    open.value = false
    emit('saved')
  } catch (e: any) { toast.push(e?.data?.statusMessage || '操作失败', 'err') }
}
</script>

<template>
  <UiModal v-model:open="open" :title="admin ? '编辑管理员' : '添加管理员'" width="420px">
    <label class="c-field"><span class="c-label">姓名</span><input v-model="form.name" class="c-input" :disabled="!!admin"></label>
    <label class="c-field"><span class="c-label">{{ admin ? '新密码（留空不改）' : '密码' }}</span><input v-model="form.password" type="password" class="c-input" autocomplete="new-password"></label>
    <label class="c-field"><span class="c-label">角色</span>
      <select v-model="form.role" class="qz-select"><option value="admin">管理员</option><option value="super_admin">超级管理员</option></select>
    </label>
    <template #footer>
      <button type="button" class="c-btn c-btn-line" @click="open = false">取消</button>
      <button type="button" class="c-btn c-btn-primary" @click="submit">{{ admin ? '保存' : '添加' }}</button>
    </template>
  </UiModal>
</template>
