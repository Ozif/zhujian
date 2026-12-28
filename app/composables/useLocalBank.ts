// @description 本地题库：答题/背诵各存一份（zhujian.localBank.quiz / .recite），作答进度各一份；全程 0 题库数据网络请求
// @see ../../quiz-v2-目录树.md；导入校验走 POST /api/local-bank/validate 复用服务端同一份校验器（只传文本、不落盘）
import type { MaybeRefOrGetter } from 'vue'
import type { BankContent } from './useBanks'

export type LocalMode = 'quiz' | 'recite'

export interface LocalBank {
  meta: { title: string; source?: string; note?: string }
  questions: BankContent['questions']
  importedAt: number
}

/** 单题进度：作答记录与错题标记 */
export interface QuestionProgress {
  /** 用户提交的答案 */
  answer?: string
  /** 是否判对 */
  correct?: boolean
  /** 是否在错题本 */
  wrong?: boolean
  /** 背诵自评：remember / fuzzy / forget（保留字段，句遮模式暂不用） */
  grade?: string
}

const bankKey = (m: LocalMode) => `zhujian.localBank.${m}`
const progressKey = (m: LocalMode) => `zhujian.localProgress.${m}`

/**
 * @description 本地题库读写
 * @param mode quiz | recite，决定用哪个 localStorage key。可以传响应式的值（如学习页的当前 Tab）：
 *   学习页切 Tab 只改 URL 查询参数、组件不会重建，mode 必须跟着变，否则背诵 Tab 里导入的题库会写进答题的槽
 */
export function useLocalBank(mode: MaybeRefOrGetter<LocalMode>) {
  // 两个模式的内存态都在 setup 里先建好（useState 只能这样调用），再用 computed 按当前 mode 取用
  const quizBank = useState<LocalBank | null>('lb-quiz', () => null)
  const reciteBank = useState<LocalBank | null>('lb-recite', () => null)
  const quizProgress = useState<Record<string, QuestionProgress>>('lbp-quiz', () => ({}))
  const reciteProgress = useState<Record<string, QuestionProgress>>('lbp-recite', () => ({}))

  const bankOf = (m: LocalMode) => (m === 'quiz' ? quizBank : reciteBank)
  const progressOf = (m: LocalMode) => (m === 'quiz' ? quizProgress : reciteProgress)
  const currentMode = computed(() => toValue(mode))

  const bank = computed<LocalBank | null>({
    get: () => bankOf(currentMode.value).value,
    set: (v) => { bankOf(currentMode.value).value = v },
  })
  const progress = computed<Record<string, QuestionProgress>>({
    get: () => progressOf(currentMode.value).value,
    set: (v) => { progressOf(currentMode.value).value = v },
  })

  onMounted(() => {
    // 本机数据两种模式一起读入，与当前 mode 无关
    try {
      for (const m of ['quiz', 'recite'] as const) {
        const raw = localStorage.getItem(bankKey(m))
        if (raw) bankOf(m).value = JSON.parse(raw)
        const p = localStorage.getItem(progressKey(m))
        if (p) progressOf(m).value = JSON.parse(p)
      }
    } catch {
      // 损坏的数据当作没有
    }
  })

  /** 进度写回 localStorage（防抖由调用方控制，这里直接写） */
  function saveProgress(): void {
    if (!import.meta.client) return
    localStorage.setItem(progressKey(currentMode.value), JSON.stringify(progress.value))
  }

  /**
   * @description 导入：配额检查 → 服务端校验 → 写入
   * @param rawText 文件原始文本
   * @returns 成功 LocalBank；失败 Error（中文消息，弹窗直接展示）
   */
  async function importBank(rawText: string): Promise<LocalBank | Error> {
    if (new Blob([rawText]).size > 4.5 * 1024 * 1024) return new Error('题库过大（超过 4.5MB），请精简后导入')
    const result = await $fetch<{ ok: boolean; errors: string[] }>('/api/local-bank/validate', { method: 'POST', body: { raw: rawText } })
    if (!result.ok) return new Error(result.errors.join('\n'))

    const parsed = JSON.parse(rawText) as BankContent
    const next: LocalBank = { meta: parsed.meta, questions: parsed.questions, importedAt: Date.now() }
    // 写入前再取一次当前 mode：校验是异步的，期间用户可能已经切到了另一个 Tab
    const m = currentMode.value
    localStorage.setItem(bankKey(m), JSON.stringify(next))
    // 进度按题号存，换一套题后旧作答会错位到新题上，所以覆盖导入时连同进度一起清掉（与覆盖确认框的文案一致）
    localStorage.removeItem(progressKey(m))
    progressOf(m).value = {}
    bankOf(m).value = next
    return next
  }

  /** 清空本地题库与其进度 */
  function clear(): void {
    if (!import.meta.client) return
    const m = currentMode.value
    localStorage.removeItem(bankKey(m))
    localStorage.removeItem(progressKey(m))
    bankOf(m).value = null
    progressOf(m).value = {}
  }

  return { bank, progress, importBank, clear, saveProgress }
}
