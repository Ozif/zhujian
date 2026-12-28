<script setup lang="ts">
// @description 背诵卡：题干 + 答案按段落 <p class="rc-para"> 分组、每句 <span class="rc-seg">；被遮句为墨块，点击 peek 显现
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 article.qz-card + div.rc-answer
// 对齐旧站：鼠标悬停临时显现（CSS）；设计稿：点击 toggle peek
import type { BankQuestion } from '~/composables/useBanks'
import type { Seg } from '~/composables/useReciteSession'

const props = defineProps<{
  index: number
  total: number
  q: BankQuestion
  paras: Seg[][]
  isPeeked: (pi: number, si: number) => boolean
  bankId: string
}>()
const emit = defineEmits<{ peek: [pi: number, si: number] }>()

function mediaSrc(p: string): string {
  if (/^(https?:)?\/\//i.test(p) || p.startsWith('/')) return p
  return `/api/media/${encodeURIComponent(props.bankId)}/${p.split('/').map(encodeURIComponent).join('/')}`
}

// KaTeX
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
    try { katex.default.render(tex, el, { displayMode: el.dataset.display === '1', throwOnError: false }); el.classList.add('katex-rendered') } catch { /* 保留原文 */ }
  }
}
// rc-answer 初始 opacity:0（入场动效），挂载后点亮；换题时重播
const answerEl = ref<HTMLElement | null>(null)
function playAnswer() {
  if (!answerEl.value) return
  answerEl.value.classList.remove('is-in')
  void answerEl.value.offsetWidth
  answerEl.value.classList.add('is-in')
}
onMounted(() => { renderMath(); playAnswer() })
watch(() => props.q, () => { nextTick(renderMath); nextTick(playAnswer) })
</script>

<template>
  <article ref="root" class="qz-card rc-card">
    <div class="qz-meta">
      <span class="qz-no" id="rc-no">第 {{ index + 1 }}/{{ total }} 题</span>
      <span class="c-chip">简答背诵</span>
    </div>
    <p class="qz-stem" id="rc-stem" v-html="withMath(q.title)" />
    <div v-if="q.titleImg?.length" class="rc-figure qz-figure">
      <img v-for="(s, i) in q.titleImg" :key="i" :src="mediaSrc(s)" :alt="`题图 ${i + 1}`" loading="lazy">
    </div>

    <div id="rc-answer" ref="answerEl" class="rc-answer">
      <p v-for="(segs, pi) in paras" :key="pi" class="rc-para">
        <span
          v-for="(s, si) in segs" :key="si" class="rc-seg"
          :class="{ masked: s.m, peek: s.m && isPeeked(pi, si) }"
          @click="s.m && emit('peek', pi, si)"
          v-html="withMath(s.t)"
        />
      </p>
    </div>

    <!-- 背诵页的「解析」叫「助记」（2026-12-28 用户要求）：这里放的是帮记忆的提示，不是题目解析 -->
    <div v-if="q.analysis && q.analysis !== '无'" class="rc-analysis qz-explain">
      <p><span class="c-chip">助记</span> <span v-html="withMath(q.analysis)" /></p>
    </div>
  </article>
</template>
