// @description 科目列表（学习页科目卡数据）：GET /api/subjects，含各 mode 的题库数/题目数
// @see ../../quiz-v2-目录树.md
import type { SubjectRow } from '~/../server/utils/db'

export type { SubjectRow }

export function useSubjects() {
  // key 固定，多个页面共享同一份缓存
  const { data, pending, error, refresh } = useFetch<SubjectRow[]>('/api/subjects', { key: 'subjects' })
  return { subjects: computed(() => data.value ?? []), pending, error, refresh }
}
