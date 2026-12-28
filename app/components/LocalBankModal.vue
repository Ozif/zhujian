<script setup lang="ts">
// @description 本地题库导入弹窗：示例 JSON（可折叠 + 复制）→ 选文件/粘贴 → 校验错误逐条 → 已有则覆盖确认
// @see ../quiz-v2-目录树.md；PRD FR-2
import type { LocalMode } from '~/composables/useLocalBank'
const props = defineProps<{ mode: LocalMode }>()
const open = defineModel<boolean>('open', { default: false })

// 传 getter：学习页切 Tab 时弹窗不重建，mode 要跟着当前 Tab 变，否则会把背诵题库写进答题的槽
const { bank, importBank } = useLocalBank(() => props.mode)
const toast = useToast()
const rawText = ref('')
const errors = ref<string[]>([])
const busy = ref(false)
const showSample = ref(false)
const step = ref<'input' | 'confirm'>('input')
/** 已选文件名（只为显示） */
const fileName = ref('')

const SAMPLE = `{
  "llm_prompt": "（可选）给 AI 看的整理说明",
  "meta": { "title": "我的题库", "source": "", "note": "" },
  "questions": [
    { "title": "题干", "type": "single",
      "options": [{ "key": "A", "text": "选项A" }, { "key": "B", "text": "选项B" }],
      "answer": "A", "analysis": "解析",
      "titleImg": [], "answerImg": [], "analysisImg": [],
      "titleCode": "", "answerCode": "", "analysisCode": "" },
    { "title": "填空/简答", "type": "gap", "answer": "答案文本", "analysis": "" }
  ]
}`

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  fileName.value = file.name
  rawText.value = await file.text()
}

function reset() {
  rawText.value = ''; fileName.value = ''; errors.value = []; step.value = 'input'; busy.value = false
}
watch(open, v => { if (v) reset() })

/** 第一步：校验；通过且已有题库 → 进覆盖确认 */
async function tryImport() {
  errors.value = []
  busy.value = true
  try {
    if (!rawText.value.trim()) { errors.value = ['请选择文件或粘贴 JSON']; return }
    // 先只校验不写入：用一个临时实例判断
    const result = await $fetch<{ ok: boolean; errors: string[] }>('/api/local-bank/validate', { method: 'POST', body: { raw: rawText.value } })
    if (!result.ok) { errors.value = result.errors; return }
    if (bank.value) { step.value = 'confirm'; return }
    await doImport()
  } catch {
    errors.value = ['校验请求失败，请检查网络']
  } finally {
    busy.value = false
  }
}

/** 真正写入 */
async function doImport() {
  busy.value = true
  try {
    const result = await importBank(rawText.value)
    if (result instanceof Error) { errors.value = result.message.split('\n'); step.value = 'input'; return }
    toast.push(`已导入「${result.meta.title}」（${result.questions.length} 题）`, 'ok')
    open.value = false
  } finally {
    busy.value = false
  }
}

async function copySample() {
  await navigator.clipboard.writeText(SAMPLE).catch(() => null)
  toast.push('示例已复制', 'ok')
}
</script>

<template>
  <UiModal v-model:open="open" title="导入本地题库" width="560px">
    <!-- 第一步：输入 -->
    <div v-if="step === 'input'" class="local-import">
      <label class="c-field">
        <span class="c-label">选择题库 JSON 文件</span>
        <!-- 原生文件按钮是浏览器默认样式，与整体不搭：把它视觉隐藏，用按钮样式的 span 触发，旁边显示已选文件名 -->
        <span class="local-file">
          <input class="c-sr" type="file" accept=".json,application/json" @change="onFile">
          <span class="c-btn c-btn-line c-btn-sm">选择文件</span>
          <span class="local-file-name c-muted">{{ fileName || '未选择文件' }}</span>
        </span>
      </label>
      <p class="c-micro c-muted">或直接粘贴</p>
      <textarea v-model="rawText" class="local-import-textarea" rows="8" placeholder='{"meta":{"title":"…"},"questions":[…]}' />
      <button type="button" class="c-btn c-btn-line c-btn-sm" @click="showSample = !showSample">{{ showSample ? '收起' : '查看' }}示例格式</button>
      <div v-if="showSample" class="local-sample">
        <pre>{{ SAMPLE }}</pre>
        <button type="button" class="c-btn c-btn-line c-btn-sm" @click="copySample">复制</button>
      </div>
      <ul v-if="errors.length" class="local-errors">
        <li v-for="(e, i) in errors" :key="i">{{ e }}</li>
      </ul>
    </div>

    <!-- 第二步：覆盖确认 -->
    <div v-else class="local-import">
      <p class="c-body">本机已有一份{{ mode === 'quiz' ? '答题' : '背诵' }}题库：</p>
      <p class="c-body"><b>{{ bank?.meta.title }}</b>（{{ bank?.questions.length }} 题）</p>
      <p class="c-body c-muted">{{ mode === 'quiz' ? '答题' : '背诵' }}模式只能存一份，继续将覆盖它，旧的作答记录也会清掉。</p>
    </div>

    <template #footer>
      <button type="button" class="c-btn c-btn-line" @click="open = false">取消</button>
      <button v-if="step === 'input'" type="button" class="c-btn c-btn-primary" :disabled="busy" @click="tryImport">{{ busy ? '校验中…' : '导入' }}</button>
      <button v-else type="button" class="c-btn c-btn-primary" :disabled="busy" @click="doImport">{{ busy ? '导入中…' : '覆盖并导入' }}</button>
    </template>
  </UiModal>
</template>
