// @description 知识点列表：?subject= → PDF 与链接混排，新→旧（知识点页 / 后台知识点子页签）
// @see ../quiz-v2-目录树.md；只做索引查询，不读文件
export default defineEventHandler((event) => {
  const q = getQuery(event)
  return listKnowledge(String(q.subject ?? ''))
})
