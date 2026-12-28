// @description 登录页守卫：已经登录的人打开 /admin/login，不必再登录，直接送进后台
// @see ../../quiz-v2-目录树.md；与 admin-auth.ts 配对使用

/**
 * @description 向服务端确认登录态，已登录则跳转 /admin
 * @returns 已登录时返回重定向；未登录放行（返回 undefined）
 */
export default defineNuxtRouteMiddleware(async () => {
  const { isLoggedIn, load } = useAdmin()
  await load()
  if (isLoggedIn.value) return navigateTo('/admin')
})
