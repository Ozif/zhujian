// @description 答题会话：按模式/题型/顺序生成 round 队列；判分；错题本（显示答案时答错自动加入）；提交结果统计；进度持久化
// @see ../../quiz-v2-目录树.md；对齐旧站 pages/app/pages/quiz/index.vue 的 buildRound/judge/applySettings，并按用户要求去掉统计条
// 模式：practice 练习 / wrong 错题 / recite 背题；显示：single 逐题 / all 全局
import type { BankQuestion } from './useBanks'
import type { QuestionProgress } from './useLocalBank'

export type QuizMode = 'practice' | 'wrong' | 'recite'
export type DisplayMode = 'single' | 'all'

/** round 中的一项：originalIndex 是题在题库数组里的下标，错题本按它定位 */
export interface RoundItem {
  originalIndex: number
  q: BankQuestion
  /** 选项乱序后的显示顺序（存原 options 下标）；顺序模式为 [0,1,2,…] */
  optionOrder: number[]
}

/** 设置：侧栏改 draft，点「确定」才复制到 applied 并重建 round */
export interface QuizSettings {
  mode: QuizMode
  /** 勾选的题型；空数组 = 全部 */
  types: string[]
  /** 题目顺序：seq 顺序 / shuf 乱序 */
  order: 'seq' | 'shuf'
  /** 选项顺序：seq 原序 / shuf 乱序 */
  optionOrder: 'seq' | 'shuf'
  display: DisplayMode
}

export const DEFAULT_SETTINGS: QuizSettings = { mode: 'practice', types: [], order: 'seq', optionOrder: 'seq', display: 'single' }

/** 填空题的标准答案列表：旧站数据里 gap 的 answer 是数组（每空一个元素）；也兼容字符串用 || 分隔 */
export function gapAnswers(q: BankQuestion): string[] {
  const a = q.answer as unknown
  if (Array.isArray(a)) return a.map(String)
  return String(a ?? '').split('||')
}

/** 判分：single 严格相等；multiple 排序后比；gap 逐空 trim 比对；short 不判分返回 null */
export function judge(q: BankQuestion, userAnswer: string): boolean | null {
  if (q.type === 'single') return userAnswer === String(q.answer)
  if (q.type === 'multiple') {
    const norm = (s: string) => s.split('').sort().join('')
    return userAnswer.length > 0 && norm(userAnswer) === norm(String(q.answer))
  }
  if (q.type === 'gap') {
    const answers = gapAnswers(q)
    const users = userAnswer.split('||')
    if (!users.some(u => u.trim())) return false
    return answers.every((a, i) => (users[i] ?? '').trim() === a.trim())
  }
  return null
}

/** 填空题的空数 */
export function gapCount(q: BankQuestion): number {
  return Math.max(1, gapAnswers(q).length)
}

/** 提交统计（只统计客观题：单选 + 多选 + 填空） */
export interface SubmitStat {
  total: number
  answered: number
  correct: number
  /** 正确率（answered 为 0 时 null） */
  accuracy: number | null
  /** 逐题型 */
  byType: Record<string, { total: number; answered: number; correct: number }>
}

export function useQuizSession(
  questions: Ref<BankQuestion[]>,
  progress: Ref<Record<string, QuestionProgress>>,
  saveProgress: () => void,
) {
  // ---- 设置：草稿 vs 已应用 ----
  const draft = reactive<QuizSettings>({ ...DEFAULT_SETTINGS, types: [] })
  const applied = ref<QuizSettings>({ ...DEFAULT_SETTINGS, types: [] })

  const round = ref<RoundItem[]>([])
  const current = ref(0)
  // 本轮作答：originalIndex → 用户答案（多选 "ABD"，填空 "a||b"）
  const answers = ref<Record<number, string>>({})
  // 已揭示答案的题：originalIndex → true
  const revealed = ref<Record<number, boolean>>({})

  /** 把草稿设置应用到本轮（侧栏点「确定」时调） */
  function applySettings(): void {
    applied.value = { ...draft, types: [...draft.types] }
    buildRound()
  }

  /** 按已应用设置重建 round */
  function buildRound(): void {
    const s = applied.value
    let list = questions.value.map((q, i) => ({ originalIndex: i, q }))
    if (s.mode === 'wrong') {
      list = list.filter(it => progress.value[String(it.originalIndex)]?.wrong)
    } else if (s.types.length) {
      list = list.filter(it => s.types.includes(it.q.type))
    }
    // 题序：乱序用 Fisher–Yates
    const idx = list.map((_, i) => i)
    if (s.order === 'shuf') {
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[idx[i], idx[j]] = [idx[j], idx[i]]
      }
    }
    round.value = idx.map((i) => {
      const item = list[i]
      // 选项序
      const n = item.q.options?.length ?? 0
      const oo = Array.from({ length: n }, (_, k) => k)
      if (s.optionOrder === 'shuf') {
        for (let k = n - 1; k > 0; k--) {
          const m = Math.floor(Math.random() * (k + 1))
          ;[oo[k], oo[m]] = [oo[m], oo[k]]
        }
      }
      return { ...item, optionOrder: oo }
    })
    current.value = 0
    answers.value = {}
    revealed.value = {}
  }

  // ---- 作答 ----
  function setAnswer(idx: number, v: string): void {
    if (revealed.value[idx]) return
    answers.value[idx] = v
  }

  /** 切换某题答案显示；揭示时若已作答且答错 → 自动加入错题本 */
  function toggleReveal(idx: number): 'revealed' | 'hidden' | 'recite' {
    if (applied.value.mode === 'recite') return 'recite'
    const next = !revealed.value[idx]
    revealed.value[idx] = next
    if (next) autoWrong(idx)
    return next ? 'revealed' : 'hidden'
  }

  function autoWrong(idx: number): void {
    const q = questions.value[idx]
    const a = answers.value[idx]
    if (!q || !a) return
    const correct = judge(q, a)
    if (correct === false) {
      const key = String(idx)
      progress.value[key] = { ...(progress.value[key] ?? {}), answer: a, correct: false, wrong: true }
      saveProgress()
    }
  }

  /** 手动加入 / 移出错题本；返回新状态 */
  function toggleWrong(idx: number): boolean {
    const key = String(idx)
    const prev = progress.value[key] ?? {}
    const next = !prev.wrong
    progress.value[key] = { ...prev, wrong: next }
    saveProgress()
    return next
  }

  /** 清空本题库错题本；错题模式下重建 round */
  function clearWrong(): void {
    for (const k of Object.keys(progress.value)) {
      if (progress.value[k].wrong) progress.value[k] = { ...progress.value[k], wrong: false }
    }
    saveProgress()
    if (applied.value.mode === 'wrong') buildRound()
  }

  const wrongSet = computed(() => new Set(
    Object.entries(progress.value).filter(([, v]) => v.wrong).map(([k]) => Number(k)),
  ))

  /** 本题库错题数 */
  const wrongCount = computed(() => wrongSet.value.size)

  /** 提交：统计客观题，返回结果（不自动揭示） */
  function submit(): SubmitStat {
    const stat: SubmitStat = { total: 0, answered: 0, correct: 0, accuracy: null, byType: {} }
    for (const it of round.value) {
      const q = it.q
      const a = answers.value[it.originalIndex] ?? ''
      const t = (stat.byType[q.type] ??= { total: 0, answered: 0, correct: 0 })
      stat.total++
      t.total++
      const answered = q.type === 'gap' ? a.split('||').some(s => s.trim()) : a.trim().length > 0
      if (!answered) continue
      stat.answered++
      t.answered++
      if (judge(q, a) === true) { stat.correct++; t.correct++ }
    }
    if (stat.answered > 0) stat.accuracy = Math.round(stat.correct / stat.answered * 100)
    return stat
  }

  // 题库变化时重建
  watch(() => questions.value.length, () => {
    if (!round.value.length) buildRound()
  })

  return {
    draft, applied, applySettings, buildRound,
    round, current, answers, revealed,
    setAnswer, toggleReveal, toggleWrong, clearWrong,
    wrongSet, wrongCount, submit,
  }
}
