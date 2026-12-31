<script setup lang="ts">
// @description 题卡：题干/选项/代码/图片 + 作答 + 「显示答案」「加入错题」toggle + 解析区；挂载后 KaTeX 渲染
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 article.qz-card；逐题(qz-card)与全局(qz-mini)共用
// 判分/揭示/错题逻辑全在 useQuizSession，本组件只负责展示与事件
import type { BankQuestion } from '~/composables/useBanks'
import { gapCount, gapAnswers as getGapAnswers } from '~/composables/useQuizSession'

const props = defineProps<{
  /** 显示序号（round 内）。逐题模式的题号显示在页面顶部，卡内不重复；全局模式的紧凑卡才显示 */
  index: number
  /** 题库里的题号（从 1 起）。给了、且与 round 内序号不一样时，紧凑卡上多显示一个「题库第 k 题」——和答题卡上的数字对得上 */
  number?: number
  q: BankQuestion
  /** 选项显示顺序（原 options 下标数组） */
  optionOrder: number[]
  modelValue: string
  /** 已揭示答案 */
  revealed: boolean
  /** 背题模式：锁定作答、默认展示答案、正确项高亮 */
  locked?: boolean
  /** 在错题本 */
  wrong?: boolean
  /** 全局模式用紧凑卡 qz-mini */
  compact?: boolean
  /** 题库 id（拼图片路径用） */
  bankId: string
}>()
const emit = defineEmits<{ 'update:modelValue': [v: string]; reveal: []; toggleWrong: [] }>()

const TYPE_LABEL: Record<string, string> = { single: '单选', multiple: '多选', gap: '填空', short: '简答' }
const isChoice = computed(() => props.q.type === 'single' || props.q.type === 'multiple')
const isMulti = computed(() => props.q.type === 'multiple')
const gaps = computed(() => (props.q.type === 'gap' ? gapCount(props.q) : 0))
const showAnswer = computed(() => props.revealed || !!props.locked)

// 选项选择状态
const picked = computed(() => new Set(props.modelValue ? props.modelValue.split('') : []))
function toggleKey(k: string) {
  if (props.locked || props.revealed) return
  if (isMulti.value) {
    const next = new Set(picked.value)
    if (next.has(k)) next.delete(k)
    else next.add(k)
    emit('update:modelValue', [...next].sort().join(''))
  } else {
    emit('update:modelValue', k)
  }
}
const isCorrectKey = (k: string) => showAnswer.value && props.q.answer.includes(k)
const isPickedWrong = (k: string) => showAnswer.value && picked.value.has(k) && !props.q.answer.includes(k)

// 填空：多空用 || 拼接
function gapValue(i: number): string {
  return props.modelValue.split('||')[i] ?? ''
}
function setGap(i: number, v: string) {
  if (props.locked || props.revealed) return
  const arr = Array.from({ length: gaps.value }, (_, k) => (props.modelValue.split('||')[k] ?? ''))
  arr[i] = v
  emit('update:modelValue', arr.join('||'))
}
const gapAnswers = computed(() => getGapAnswers(props.q))
const gapState = (i: number): '' | 'is-ok' | 'is-no' => {
  if (!showAnswer.value) return ''
  return gapValue(i).trim() === (gapAnswers.value[i] ?? '').trim() ? 'is-ok' : 'is-no'
}

// 判定标签（揭示后）
const verdict = computed<'ok' | 'no' | null>(() => {
  if (!showAnswer.value || props.q.type === 'short') return null
  if (props.q.type === 'gap') return gapAnswers.value.every((a, i) => gapValue(i).trim() === a.trim()) ? 'ok' : 'no'
  const norm = (s: string) => s.split('').sort().join('')
  return norm(props.modelValue) === norm(String(props.q.answer)) ? 'ok' : 'no'
})

// 图片路径：/api/media/{bankId}/{img/xxx}
function mediaSrc(p: string): string {
  if (/^(https?:)?\/\//i.test(p) || p.startsWith('/')) return p
  return `/api/media/${encodeURIComponent(props.bankId)}/${p.split('/').map(encodeURIComponent).join('/')}`
}

// KaTeX：挂载后与内容变化后渲染 .qz-math；renderSeq 防竞态
const root = ref<HTMLElement | null>(null)
let renderSeq = 0
async function renderMath() {
  if (!import.meta.client || !root.value) return
  const seq = ++renderSeq
  await import('katex/dist/katex.min.css')
  const katex = await import('katex')
  if (seq !== renderSeq) return
  for (const el of root.value.querySelectorAll<HTMLElement>('.qz-math:not(.katex-rendered)')) {
    const tex = el.dataset.tex ?? ''
    if (!tex) continue
    try {
      katex.default.render(tex, el, { displayMode: el.dataset.display === '1', throwOnError: false })
      el.classList.add('katex-rendered')
    } catch { /* 公式有误保留原文 */ }
  }
}
onMounted(renderMath)
watch(() => [props.q.title, props.q.analysis, showAnswer.value], () => nextTick(renderMath))
</script>

<template>
  <article ref="root" :class="[compact ? 'qz-mini' : 'qz-card', { 'qz-beishu': locked }]">
    <div class="qz-meta">
      <span v-if="compact" class="qz-no">第 {{ index + 1 }} 题<template v-if="number && number !== index + 1"> · 题库第 {{ number }} 题</template></span>
      <span class="c-chip">{{ TYPE_LABEL[q.type] }}</span>
      <span v-if="verdict" class="qz-verdict" :class="verdict">
        <svg class="c-icon" aria-hidden="true"><use :href="verdict === 'ok' ? '#i-check' : '#i-close'" /></svg>
        {{ verdict === 'ok' ? '答对' : '答错' }}
      </span>
      <span v-if="wrong" class="c-chip qz-wrong-on">错题</span>
    </div>

    <p class="qz-stem" v-html="withMath(q.title)" />

    <pre v-if="q.titleCode" class="qz-code"><code>{{ q.titleCode }}</code></pre>
    <div v-if="q.titleImg?.length" class="qz-figure">
      <img v-for="(s, i) in q.titleImg" :key="i" :src="mediaSrc(s)" :alt="`题图 ${i + 1}`" loading="lazy">
    </div>

    <!-- 选择题 -->
    <div v-if="isChoice && q.options" class="qz-opts" :role="isMulti ? 'group' : 'radiogroup'" :aria-label="`${TYPE_LABEL[q.type]}选项`">
      <button
        v-for="oi in optionOrder" :key="oi" type="button" class="qz-opt"
        :class="{ 'is-sel': picked.has(q.options[oi].key), 'is-ok': isCorrectKey(q.options[oi].key), 'is-no': isPickedWrong(q.options[oi].key) }"
        :role="isMulti ? 'checkbox' : 'radio'" :aria-checked="picked.has(q.options[oi].key)" :disabled="locked || revealed"
        @click="toggleKey(q.options[oi].key)"
      >
        <span class="qz-key" aria-hidden="true">{{ q.options[oi].key }}</span>
        <span v-html="withMath(q.options[oi].text)" />
      </button>
    </div>

    <!-- 填空：按空数渲染输入框 -->
    <div v-else-if="q.type === 'gap'" class="qz-gaps">
      <div v-for="i in gaps" :key="i" class="qz-gap-row">
        <span class="c-micro c-muted">{{ gaps > 1 ? `第 ${i} 空` : '作答' }}</span>
        <input class="qz-input" :class="gapState(i - 1)" :value="gapValue(i - 1)" :disabled="locked || revealed" placeholder="写下你的答案" @input="setGap(i - 1, ($event.target as HTMLInputElement).value)">
      </div>
    </div>

    <!-- 简答 -->
    <textarea v-else class="qz-input" :value="modelValue" :disabled="locked || revealed" rows="3" placeholder="写下你的答案" @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)" />

    <!-- 「显示答案 / 加入错题」：全局模式的紧凑卡也要有（2026-12-30 用户要求；设计稿里紧凑卡没放，导致全局模式下没法看答案、没法加错题） -->
    <div class="qz-card-actions">
      <button class="c-btn c-btn-line c-btn-sm" type="button" :aria-pressed="revealed" :disabled="locked" @click="emit('reveal')">{{ revealed ? '隐藏答案' : '显示答案' }}</button>
      <button class="c-btn c-btn-line c-btn-sm" :class="{ 'qz-wrong-on': wrong }" type="button" @click="emit('toggleWrong')">{{ wrong ? '移出错题' : '加入错题' }}</button>
    </div>

    <div v-if="showAnswer" class="qz-explain">
      <p v-if="q.answerCode" class="qz-code"><code>{{ q.answerCode }}</code></p>
      <div v-if="q.answerImg?.length" class="qz-figure"><img v-for="(s, i) in q.answerImg" :key="i" :src="mediaSrc(s)" :alt="`答案图 ${i + 1}`" loading="lazy"></div>
      <p><span class="c-chip">答案</span> <span v-html="withMath(Array.isArray(q.answer) ? q.answer.join(' ｜ ') : q.answer)" /></p>
      <template v-if="q.analysis && q.analysis !== '无'">
        <p v-if="q.analysisCode" class="qz-code"><code>{{ q.analysisCode }}</code></p>
        <div v-if="q.analysisImg?.length" class="qz-figure"><img v-for="(s, i) in q.analysisImg" :key="i" :src="mediaSrc(s)" :alt="`解析图 ${i + 1}`" loading="lazy"></div>
        <p><span class="c-chip">解析</span> <span v-html="withMath(q.analysis)" /></p>
      </template>
    </div>
  </article>
</template>
