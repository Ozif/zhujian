// @description 科目列表 + 各 mode 题库数/题目总数（学习页科目卡数据，全走 SQLite 0 文件 IO）
// @see ../quiz-v2-目录树.md；两端学习页共用
export default defineEventHandler(() => {
  return listSubjectsWithCounts()
})
