// @description 答题会话：按模式/题型/顺序/题数生成 round 队列；判分；错题本（显示答案时答错自动加入）；提交结果统计；
//              答题记录（每答一题就存进 progress：回填 / 答题卡 / 按题数抽题时跳过已答 / 清除都从它来）
// @see ../../quiz-v2-目录树.md；对齐旧站 pages/app/pages/quiz/index.vue 的 buildRound/judge/applySettings，并按用户要求去掉统计条
// 模式：practice 练习 / wrong 错题 / recite 背题；显示：single 逐题 / all 全局
// 2026-12-30 用户要求（练习模式）：可选本轮做 20 / 50 / 100 / 自定义 / 全部 题；记录写了哪些题、选了什么、写了什么，
//   下次进入自动回填接上进度；可以清除答题记录；答题卡看哪些写了哪些没写、点题号跳过去；
//   限定了题数时：乱序只抽还没答的题（剩下的不够数就全要），顺序从第一道没答的题开始；
//   选「全部」时（2026-12-31 用户要求）：整库都进本轮、从第 1 题开始，答过的题照样显示（回填答案），不被藏起来
import type { BankQuestion } from './useBanks'
import type { QuestionProgress } from './useLocalBank'

export type QuizMode = 'practice' | 'wrong' | 'recite'
export type DisplayMode = 'single' | 'all'
/** 本轮题数：'all' = 全部；数字 = 固定数量 */
export type QuestionCount = number | 'all'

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
  /** 练习模式下一轮做多少题。只在练习模式下生效（错题 / 背题模式永远是全部） */
  count: QuestionCount
}

export const DEFAULT_SETTINGS: QuizSettings = { mode: 'practice', types: [], order: 'seq', optionOrder: 'seq', display: 'single', count: 'all' }

/** 答题卡里的一格 */
export interface SheetItem {
  /** 题在题库数组里的下标 */
  originalIndex: number
  /** 题库里的题号（从 1 起；答题卡上显示的数字） */
  number: number
  /** 答过（答题记录里有内容） */
  answered: boolean
  /** 在当前轮次里的位置；不在本轮为 -1 */
  pos: number
}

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

/** 这道题算不算「答过」：选择题有选项、填空至少一空有字、简答有字 */
export function isAnswered(q: BankQuestion, answer: string | undefined): boolean {
  if (!answer) return false
  return q.type === 'gap' ? answer.split('||').some(s => s.trim()) : answer.trim().length > 0
}

/** 原地洗牌（Fisher–Yates） */
function shuffle<T>(list: T[]): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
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

/**
 * @description 答题会话。progress 是本题库的进度（题库下标 → { answer, correct, wrong }），由调用方持久化到 localStorage；
 *   答题记录就记在它的 answer 上
 * @param questions 当前题库的题目
 * @param progress 当前进度的响应式引用
 * @param saveProgress 把 progress 写回 localStorage
 */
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
  // 本轮作答：originalIndex → 用户答案（多选 "ABD"，填空 "a||b"）。重建 round 时先从答题记录回填
  const answers = ref<Record<number, string>>({})
  // 已揭示答案的题：originalIndex → true
  const revealed = ref<Record<number, boolean>>({})

  /** 某题在答题记录里的答案（没答过是 undefined） */
  function savedAnswer(idx: number): string | undefined {
    return progress.value[String(idx)]?.answer
  }

  /** 可能进本轮的题（按已应用设置过滤：错题模式 = 错题本里的题，否则按题型），保持题库原顺序。抽题与答题卡都用它 */
  function poolItems(): Array<{ originalIndex: number; q: BankQuestion }> {
    const s = applied.value
    let list = questions.value.map((q, i) => ({ originalIndex: i, q }))
    if (s.mode === 'wrong') {
      list = list.filter(it => progress.value[String(it.originalIndex)]?.wrong)
    } else if (s.types.length) {
      list = list.filter(it => s.types.includes(it.q.type))
    }
    return list
  }

  /** 把草稿设置应用到本轮（侧栏点「确定」时调）。自定义题数取整、至少 1 */
  function applySettings(): void {
    const count: QuestionCount = typeof draft.count === 'number' ? Math.max(1, Math.floor(draft.count) || 1) : 'all'
    applied.value = { ...draft, types: [...draft.types], count }
    buildRound()
  }

  /**
   * @description 按已应用设置重建 round
   * @param startIdx 从答题卡点进来的题（题库下标）。给了就把它放进本轮并停在它上面；不给就按默认规则定起点
   */
  function buildRound(startIdx?: number): void {
    const s = applied.value
    const list = poolItems()
    // 本轮要包含的题，以及重建后停在本轮的第几题
    let picked = list
    let currentInRound = 0

    if (s.mode === 'practice') {
      if (s.order === 'shuf') {
        // 按题数抽时只从还没答的题里抽（剩下的不够数就全要）；「全部」则是整个题库都进本轮——答过的也在、照样回填答案，
        // 只是打乱顺序（2026-12-31 用户要求：全部模式下进来时已答的题也要显示，不能被藏起来）
        const rest = s.count === 'all' ? [...list] : list.filter(it => !isAnswered(it.q, savedAnswer(it.originalIndex)))
        shuffle(rest)
        // 从答题卡点进来的题：就算答过也排在第一个
        if (startIdx !== undefined) {
          const first = list.find(it => it.originalIndex === startIdx)
          if (first) {
            const at = rest.indexOf(first)
            if (at >= 0) rest.splice(at, 1)
            rest.unshift(first)
          }
        }
        picked = s.count === 'all' ? rest : rest.slice(0, s.count)
      } else {
        // 顺序：从起点往后取 count 道（不够就取到末尾）。
        // 按题数抽、没指定起点时 = 从第一道没答的题开始（都答过了就从头）；
        // 「全部」没指定起点时 = 从第 1 题开始，整库都在本轮里，答过的也照常显示（回填答案）
        let start = 0
        if (startIdx !== undefined) {
          const at = list.findIndex(it => it.originalIndex === startIdx)
          if (at >= 0) start = at
        } else if (s.count !== 'all') {
          const at = list.findIndex(it => !isAnswered(it.q, savedAnswer(it.originalIndex)))
          start = at >= 0 ? at : 0
        }
        if (s.count === 'all') {
          picked = list
          currentInRound = start
        } else {
          picked = list.slice(start, start + s.count)
        }
      }
    }

    round.value = picked.map((item) => {
      // 选项序
      const n = item.q.options?.length ?? 0
      const oo = Array.from({ length: n }, (_, k) => k)
      if (s.optionOrder === 'shuf') shuffle(oo)
      return { ...item, optionOrder: oo }
    })
    current.value = Math.min(currentInRound, Math.max(0, round.value.length - 1))
    revealed.value = {}
    seedAnswers()
  }

  /** 用答题记录回填本轮的题（背题模式看作答没意义，不回填） */
  function seedAnswers(): void {
    answers.value = {}
    if (applied.value.mode === 'recite') return
    for (const it of round.value) {
      const a = savedAnswer(it.originalIndex)
      if (a) answers.value[it.originalIndex] = a
    }
  }

  // 进度换了一份（切题库、或页面挂载后从 localStorage 读进来）时，用新进度重新回填当前轮次
  watch(progress, seedAnswers)

  // ---- 作答 ----
  function setAnswer(idx: number, v: string): void {
    if (revealed.value[idx]) return
    answers.value[idx] = v
    recordAnswer(idx, v)
  }

  /** 把这一题的作答写进答题记录。清空作答 = 删掉这条记录；错题标记不动 */
  function recordAnswer(idx: number, v: string): void {
    const key = String(idx)
    const prev = progress.value[key]
    if (isAnswered(questions.value[idx], v)) {
      // 答案变了，之前判的对错就不算数了，不带过去
      const { correct: _correct, ...rest } = prev ?? {}
      progress.value[key] = { ...rest, answer: v }
    } else if (prev) {
      const { answer: _answer, correct: _correct, ...rest } = prev
      if (Object.keys(rest).length) progress.value[key] = rest
      else delete progress.value[key]
    }
    saveProgress()
  }

  /** 切换某题答案显示；揭示时若已作答：记下对错，答错的自动加入错题本 */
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
    // 简答题不判分，不记
    if (correct === null) return
    const key = String(idx)
    // 答错的进错题本；答对的不动原有的错题标记
    progress.value[key] = { ...(progress.value[key] ?? {}), answer: a, correct, ...(correct === false ? { wrong: true } : {}) }
    saveProgress()
  }

  /**
   * @description 手动加入 / 移出错题本；返回新状态（true = 现在在错题本里）。
   *   错题模式下本轮就是错题列表，移出后要立刻重建本轮——否则那道题还留在页面上（按钮变成「加入错题」、计数也不变），
   *   看起来像「移出了还在错题里」（2027-01-02 用户在 App 上报告的错题按钮问题，复测时抓到的）
   * @param idx 题库下标
   * @returns 操作后这道题在不在错题本里
   */
  function toggleWrong(idx: number): boolean {
    const key = String(idx)
    const prev = progress.value[key] ?? {}
    const next = !prev.wrong
    progress.value[key] = { ...prev, wrong: next }
    saveProgress()
    if (applied.value.mode === 'wrong') {
      // 尽量停在原来的位置：移出后由下一道错题补上来，而不是跳回第一题
      const pos = current.value
      buildRound()
      current.value = Math.min(pos, Math.max(0, round.value.length - 1))
    }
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

  /**
   * @description 跳到某一题（答题卡点题号）。它在本轮里就停到它上面；
   *   不在本轮里（乱序没抽到、顺序不在这一段里）就以它为起点重建本轮：顺序 = 从它往后取，乱序 = 它排第一个、其余按题数规则来（限了题数就从未答的题里抽，「全部」就是整库）
   * @param originalIndex 题库下标
   */
  function jumpTo(originalIndex: number): void {
    const pos = round.value.findIndex(it => it.originalIndex === originalIndex)
    if (pos >= 0) {
      current.value = pos
      return
    }
    buildRound(originalIndex)
  }

  /** 清除本题库的全部答题记录（填过的答案与判过的对错），错题本标记保留；清除后本轮按新记录重建 */
  function clearAnswers(): void {
    for (const key of Object.keys(progress.value)) {
      const { answer: _answer, correct: _correct, ...rest } = progress.value[key]
      if (Object.keys(rest).length) progress.value[key] = rest
      else delete progress.value[key]
    }
    saveProgress()
    buildRound()
  }

  /** 答题卡的数据：当前设置下可能进本轮的题（题库原顺序），带「答没答 / 在不在本轮的第几题」 */
  const sheet = computed<SheetItem[]>(() => {
    const posOf = new Map<number, number>()
    round.value.forEach((it, i) => posOf.set(it.originalIndex, i))
    return poolItems().map(it => ({
      originalIndex: it.originalIndex,
      number: it.originalIndex + 1,
      answered: isAnswered(it.q, savedAnswer(it.originalIndex)),
      pos: posOf.get(it.originalIndex) ?? -1,
    }))
  })

  /** 本题库答过的题数（不限题型筛选；「清除答题记录」按钮上的数字） */
  const answeredCount = computed(() => {
    let n = 0
    for (let i = 0; i < questions.value.length; i++) {
      if (isAnswered(questions.value[i], savedAnswer(i))) n++
    }
    return n
  })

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
      const a = answers.value[it.originalIndex]
      const t = (stat.byType[q.type] ??= { total: 0, answered: 0, correct: 0 })
      stat.total++
      t.total++
      if (!isAnswered(q, a)) continue
      stat.answered++
      t.answered++
      if (judge(q, a ?? '') === true) { stat.correct++; t.correct++ }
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
    jumpTo, clearAnswers, sheet, answeredCount,
    wrongSet, wrongCount, submit,
  }
}
