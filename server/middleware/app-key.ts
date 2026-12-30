// @description App 跨域访问密钥（2026-12-30 用户定：App 密钥不做管理，env 里配一个全局的即可；网页同域不要密钥，跨域要密钥）
// @see ../../quiz-v2-目录树.md；密钥在环境变量 NUXT_APP_KEY（server 侧私有，不要放进 public）
// 背景：App（Capacitor）的页面运行在 WebView 自己的源（https://localhost）下，调接口属于跨域；
//       网页版页面与接口同源，不受这里影响。只校验 /api/**，其它路径（页面、图片、.well-known）不管。
// 规则：
//   1. 没带 Origin（curl / 服务端脚本 / 同源的普通请求）或 Origin 与本站同源 → 不校验，照常
//   2. 跨域：预检 OPTIONS 直接回 CORS 头；实际请求必须带 Authorization: Bearer <NUXT_APP_KEY>，否则 401
//      （密钥没配时拒绝一切跨域请求并在日志里提示，不会出现「忘配了就裸奔」）
// CORS 用 *：鉴权走请求头不走 cookie，不需要回显具体 Origin；浏览器不会把 cookie 带给带 Authorization 的跨域请求（APP 端 fetch 也不带 credentials）
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
}

export default defineEventHandler((event) => {
  const path = (event.path ?? '').split('?')[0]
  if (!path.startsWith('/api/')) return

  const origin = getHeader(event, 'origin')
  if (!origin) return

  // 同源判断：Origin 的 host 与请求自己的 host（Host 头，或反向代理透传的 X-Forwarded-Host）一致就是同源
  let originHost = ''
  try {
    originHost = new URL(origin).host
  } catch {
    originHost = ''
  }
  const hosts = [getHeader(event, 'host') ?? '', getHeader(event, 'x-forwarded-host') ?? '']
  if (originHost && hosts.some(h => h === originHost)) return

  // ---- 以下是跨域请求 ----
  for (const [key, value] of Object.entries(CORS_HEADERS)) setHeader(event, key, value)

  if (event.method === 'OPTIONS') {
    setResponseStatus(event, 204)
    return ''
  }

  const expected = useRuntimeConfig().appKey as string
  if (!expected) {
    console.error('[app-key] 收到跨域接口请求，但 NUXT_APP_KEY 没有配置，已拒绝。要给 App 用请在环境变量里设置 NUXT_APP_KEY')
    throw createError({ statusCode: 401, statusMessage: '服务器未配置 App 密钥' })
  }
  const header = (getHeader(event, 'authorization') ?? '').trim()
  if (header !== `Bearer ${expected}`) {
    throw createError({ statusCode: 401, statusMessage: 'App 密钥无效' })
  }
})
