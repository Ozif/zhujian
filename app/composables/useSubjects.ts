// @description 科目列表（学习页科目卡数据）：GET /api/subjects，含各 mode 的题库数/题目数
// @see ../../quiz-v2-目录树.md；App 形态（__APP_BUILD__）没有服务器接口，从本地题库索引聚合出来，接口保持一致
import type { SubjectRow } from '~/../server/utils/db'

export type { SubjectRow }

export function useSubjects() {
  if (__APP_BUILD__) {
    // App：科目就是本机的科目列表（名称 / 印章 / 简介记在科目上，由 useAppLibrary 管），题库数 / 题数按模式累计；
    // code 用科目的本机 id，它同时是科目页的路由参数（/quiz/<id>）。顺序取科目创建的先后
    const { library, ready } = useAppLibrary()
    const subjects = computed<SubjectRow[]>(() => {
      const list: SubjectRow[] = []
      const ordered = [...library.value.folders].sort((a, b) => a.createdAt - b.createdAt)
      for (let i = 0; i < ordered.length; i++) {
        const f = ordered[i]
        const counts: SubjectRow['counts'] = {}
        for (const bank of library.value.banks) {
          if (bank.subjectId !== f.id) continue
          const count = (counts[bank.mode] ??= { bank_count: 0, question_count: 0 })
          count.bank_count += 1
          count.question_count += bank.questionCount
        }
        list.push({ code: f.id, name: f.name, seal: f.seal || f.name.slice(0, 1), sort: i, desc: f.desc, counts })
      }
      return list
    })
    const error = ref<Error | null>(null)
    async function refresh(): Promise<void> {
      await useAppLibrary().load()
    }
    return { subjects, pending: computed(() => !ready.value), error, refresh }
  }

  // key 固定，多个页面共享同一份缓存
  const { data, pending, error, refresh } = useFetch<SubjectRow[]>('/api/subjects', { key: 'subjects' })
  return { subjects: computed(() => data.value ?? []), pending, error, refresh }
}
