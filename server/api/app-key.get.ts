// @description App 跨域访问密钥的查看：后台「题库管理」页标题下显示、点一下复制（2026-12-30 用户要求：所有管理员都能看到，方便填进 App 的「服务器」页）
// @see ../../quiz-v2-目录树.md；密钥本身在环境变量 NUXT_APP_KEY（server 侧私有，不进前端产物），它守的是哪一层见 ../middleware/app-key.ts
// 只认登录会话、不接受 AI 密钥：与「生成 / 修改密钥」的接口同一口径——一把 AI 密钥不该能读出另一把密钥
// 响应带 Cache-Control: no-store：明文密钥不进任何缓存。服务器没配时 key 为空字符串，前端显示「还没配置」
export default defineEventHandler((event) => {
  const auth = requireAuth(event, { allowApiKey: false })
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })

  setHeader(event, 'Cache-Control', 'no-store')
  return { key: useRuntimeConfig().appKey as string }
})
