// @description 背诵会话（句遮模式）：答案按段落 → 句子切分 → 三种遮挡模式 → 遮挡句点击 peek → 重新遮挡换奇偶 → 键盘/滑动翻页
// @see ../../quiz-v2-目录树.md；对齐设计稿 buildSegs/renderSegs 与旧站 recite/index.vue
// 句切规则（旧站）：逐字累加，遇 。？！；：… 即切；逗号顿号不切；段落按 \n 分
import type { BankQuestion } from './useBanks'

export type MaskMode = 'show' | 'alt' | 'mask'

export const MODE_LABEL: Record<MaskMode, string> = { show: '全部不遮', alt: '隔句遮', mask: '全部遮' }

/** 一句：文本 + 是否被遮 */
export interface Seg { t: string; m: boolean }

const SENT_END = /[。？！；：…]$/

/** 把一个段落切成句子（保留标点） */
export function splitSentences(para: string): string[] {
  const out: string[] = []
  let buf = ''
  for (const ch of para) {
    buf += ch
    if (SENT_END.test(ch)) { out.push(buf); buf = '' }
  }
  if (buf) out.push(buf)
  return out
}

export function useReciteSession(questions: Ref<BankQuestion[]>) {
  const mode = ref<MaskMode>('alt')
  // 隔句遮的起始奇偶：true = 遮第 1、3、5… 句；false = 遮第 2、4、6… 句。跨题延续（旧站行为）
  const altStartOdd = ref(true)
  const current = ref(0)
  // 本题被点击 peek（固定显现）的句子：用 "段落序号-句序号" 作 key
  const peeked = ref<Set<string>>(new Set())

  const total = computed(() => questions.value.length)
  const question = computed(() => questions.value[current.value])

  /** 段落 → 句子 的二维结构，每句带 masked 标记 */
  const paras = computed<Seg[][]>(() => {
    const q = question.value
    if (!q) return []
    const answer = Array.isArray(q.answer) ? q.answer.join('\n') : String(q.answer ?? '')
    let seq = 0
    return answer.split('\n').filter(p => p.trim()).map((para) => {
      return splitSentences(para).map((t) => {
        if (!/\S/.test(t)) return { t, m: false }
        if (mode.value === 'show') return { t, m: false }
        if (mode.value === 'mask') return { t, m: true }
        seq += 1
        return { t, m: (seq % 2 === 1) === altStartOdd.value }
      })
    })
  })

  /** 设置模式；alt 模式下再点一次 = 翻转奇偶（旧站行为） */
  function setMode(m: MaskMode): 'switched' | 'flipped' {
    peeked.value = new Set()
    if (m === 'alt' && mode.value === 'alt') {
      altStartOdd.value = !altStartOdd.value
      return 'flipped'
    }
    mode.value = m
    return 'switched'
  }

  /** 重新遮挡（换一批）：翻转奇偶并清 peek */
  function remask(): void {
    altStartOdd.value = !altStartOdd.value
    peeked.value = new Set()
  }

  function peekKey(pi: number, si: number): string {
    return `${pi}-${si}`
  }
  function isPeeked(pi: number, si: number): boolean {
    return peeked.value.has(peekKey(pi, si))
  }
  function togglePeek(pi: number, si: number): void {
    const next = new Set(peeked.value)
    const k = peekKey(pi, si)
    if (next.has(k)) next.delete(k)
    else next.add(k)
    peeked.value = next
  }

  /** 翻页：钳位到 [0, total-1]；返回是否翻动 */
  function nav(delta: number): boolean {
    const next = Math.min(Math.max(current.value + delta, 0), Math.max(total.value - 1, 0))
    if (next === current.value) return false
    current.value = next
    peeked.value = new Set()
    return true
  }

  return { mode, altStartOdd, current, peeked, total, question, paras, setMode, remask, isPeeked, togglePeek, nav }
}
