// @description 「同步索引」：扫描 data/ 全部题库 JSON → 比对 banks 表 → 补建/更新/清除（scp 直传兜底）
// @see ../quiz-v2-目录树.md；与 scripts/migrate.ts 共用 sync.ts；需登录；写审计
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  const report = syncIndexFromDataDir(getDb(), DATA_ROOT, true)

  writeAudit(auth.id, 'resync_index', `新增 ${report.added.length} · 更新 ${report.updated.length} · 清除 ${report.removed.length}`, getRequestIp(event), auth.viaApiKey === true)
  return report
})
