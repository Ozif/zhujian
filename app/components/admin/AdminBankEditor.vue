<script setup lang="ts">
// @description 题库上传/编辑弹窗：粘贴 JSON 或选文件 → 服务端校验 → 逐条错误展示 → 提交
// @see ../../../quiz-v2-目录树.md；上传走 POST /api/banks，编辑走 PUT /api/banks/{id}
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ bank: any | null; mode: 'quiz' | 'recite'; subject: string; title: string }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

const raw = ref('')
const errors = ref<string[]>([])
const busy = ref(false)

// 打开时：编辑 → 拉正文填入；上传 → 清空
watch(open, async (v) => {
  if (!v) return
  errors.value = []
  raw.value = ''
  if (props.bank) {
    const content = await $fetch(`/api/banks/${encodeURIComponent(props.bank.id)}`)
    delete content._index
    raw.value = JSON.stringify(content, null, 2)
  }
})

async function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) raw.value = await f.text()
}

async function submit() {
  errors.value = []
  let bank: unknown
  try { bank = JSON.parse(raw.value) } catch { errors.value = ['不是合法 JSON']; return }

  busy.value = true
  try {
    const url = props.bank ? `/api/banks/put/${encodeURIComponent(props.bank.id)}` : '/api/banks'
    const body = props.bank ? { bank } : { bank, mode: props.mode, subject: props.subject }
    const res = await $fetch(url, { method: props.bank ? 'PUT' : 'POST', body }) as any
    if (res?.ok) { toast.push(props.bank ? '已保存' : '已上传', 'ok'); open.value = false; emit('saved') }
  } catch (e: any) {
    errors.value = e?.data?.errors ?? [e?.data?.statusMessage || '提交失败']
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UiModal v-model:open="open" :title="title" width="720px">
    <label class="c-field">
      <span class="c-label">选择题库 JSON 文件</span>
      <input type="file" accept=".json,application/json" @change="onFile">
    </label>
    <p class="c-micro c-muted">或直接粘贴 / 编辑 JSON（保存时会校验结构）</p>
    <textarea v-model="raw" class="adm-json-editor" rows="18" spellcheck="false" />
    <ul v-if="errors.length" class="adm-errors"><li v-for="(e, i) in errors" :key="i">{{ e }}</li></ul>
    <template #footer>
      <button type="button" class="c-btn c-btn-line" @click="open = false">取消</button>
      <button type="button" class="c-btn c-btn-primary" :disabled="busy || !raw.trim()" @click="submit">{{ busy ? '提交中…' : (bank ? '保存' : '上传') }}</button>
    </template>
  </UiModal>
</template>
