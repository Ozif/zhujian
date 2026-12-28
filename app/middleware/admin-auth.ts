// @description 后台路由守卫：进入 /admin 前向服务端确认登录态，未登录直接重定向到登录页
// @see ../../quiz-v2-目录树.md；后台页是 CSR（nuxt.config.ts 里 /admin 走 ssr:false），本守卫只在客户端跑：
// 未登录时由客户端 navigateTo 跳到登录页（页面壳本身是公开的，靠响应头 X-Robots-Tag 不被收录）

/**
 * @description 内存里没有登录信息时向服务端确认一次；仍未登录则跳登录页
 * @returns 未登录时返回重定向；已登录放行（返回 undefined）
 */
export default defineNuxtRouteMiddleware(async () => {
  const { isLoggedIn, load } = useAdmin()
  // 已登录就直接放行，后台里切页签（改 ?tab=）不会每次都多发一次请求；
  // 退出登录会把内存里的登录态清掉，下次进入自然会重新确认
  if (isLoggedIn.value) return
  await load()
  if (!isLoggedIn.value) return navigateTo('/admin/login')
})
