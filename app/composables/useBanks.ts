// @description 题库列表与正文：列表走 SQLite 索引，正文只在打开某套题时读一次 JSON
// @see ../../quiz-v2-目录树.md；App 形态（__APP_BUILD__）改为读本地题库库（./useAppLibrary.ts），接口保持一致，页面不用区分
import type { BankRow } from '~/../server/utils/db'

/** 题库正文（JSON 结构按旧站 13 份题库核实） */
export interface BankQuestion {
  title: string
  type: 'single' | 'multiple' | 'gap' | 'short'
  options?: Array<{ key: string; text: string }>
  /** 选择题为 key 字符串（"ABD"）；旧站填空题为数组（每空一个元素）；简答为字符串 */
  answer: string | string[]
  analysis: string
  titleImg?: string[]
  answerImg?: string[]
  analysisImg?: string[]
  titleCode?: string
  answerCode?: string
  analysisCode?: string
  answerText?: string
}

export interface BankContent {
  llm_prompt?: string
  meta: { title: string; source?: string; note?: string }
  questions: BankQuestion[]
  _index?: { id: string; subject_code: string; mode: string; title: string; question_count: number; updated_at: number }
}

/**
 * @description 读一套题库的正文。网站请求接口；App 读本机文件（导入时已落盘，离线可用）
 * @param id 题库 id（App 里是本机题库 id）
 * @returns 题库正文；失败为 Error（中文说明）
 */
export async function loadBankContent(id: string): Promise<BankContent | Error> {
  if (__APP_BUILD__) return useAppLibrary().readBank(id)
  try {
    return await $fetch<BankContent>(`/api/banks/${encodeURIComponent(id)}`)
  } catch (err: unknown) {
    const msg = (err as { data?: { statusMessage?: string } })?.data?.statusMessage
    return new Error(msg || '题库加载失败')
  }
}

export function useBanks(subject: Ref<string>, mode: Ref<'quiz' | 'recite'>) {
  if (__APP_BUILD__) {
    // App：列表来自本机题库索引（按所属科目 + 模式筛），没有任何网络请求。
    // subject 路由参数是科目的本机 id（见 useSubjects.ts 的 App 分支）
    const { library, ready } = useAppLibrary()
    const banks = computed<BankRow[]>(() =>
      library.value.banks
        .filter(b => b.subjectId === subject.value && b.mode === mode.value)
        .map(b => ({
          id: b.id,
          subject_code: b.subjectId,
          mode: b.mode,
          title: b.title,
          source: null,
          note: null,
          question_count: b.questionCount,
          updated_at: b.serverUpdatedAt ?? b.importedAt,
          uploader_name: null,
        })),
    )
    // 索引在启动插件里读；还没读完的那一小会儿算「加载中」
    const pending = computed(() => !ready.value)
    return { banks, pending, openBank: loadBankContent }
  }

  // 列表在服务端就取好（useAsyncData 会在渲染前等接口回来）：直出的 HTML 里已经有全部题库名，搜索引擎读得到这一科有哪些题库；
  // 水合后直接用随页面带来的数据，不再重复请求。
  // 科目和模式在同一个页面实例里不会变，所以缓存键在创建时算一次就够。
  // '/local' 是本地题库虚拟路由：题库在本机浏览器里，不发请求
  const cacheKey = `banks:${subject.value}:${mode.value}`
  const { data, pending } = useAsyncData<BankRow[]>(cacheKey, () => {
    if (subject.value === 'local') return Promise.resolve([])
    return $fetch<BankRow[]>('/api/banks', { query: { subject: subject.value, mode: mode.value } })
  }, { watch: [subject, mode] })
  const banks = computed(() => data.value ?? [])

  /** 打开某套题：读一次正文 */
  async function openBank(id: string): Promise<BankContent | Error> {
    return loadBankContent(id)
  }

  return { banks, pending, openBank }
}
