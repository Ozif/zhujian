// @description 版本列表（公开）：最新版本卡 + 历史版本，新→旧
// @see ../quiz-v2-目录树.md
export default defineEventHandler(() => {
  return getDb().prepare('SELECT * FROM releases ORDER BY published_at DESC').all()
})
