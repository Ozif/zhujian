// @description 后台登录态与角色：决定发布页签 / 用户列表是否渲染（无权限直接隐藏，不出提示文案）
// @see ../../quiz-v2-目录树.md；进入 /admin 前由 middleware/admin-auth.ts 做守卫，本文件只负责读写登录态
import type { AdminSession } from '~/../server/utils/auth'

export function useAdmin() {
  const me = useState<AdminSession | null>('admin-me', () => null)
  const loaded = useState<boolean>('admin-loaded', () => false)
  // 服务端渲染时，这是「带上当前请求头（含 cookie）」的 $fetch；在浏览器里就是普通的 $fetch。
  // 必须用它：全局 $fetch 在服务端渲染时不会转发 cookie，路由守卫会把已登录的人误判成未登录
  const requestFetch = useRequestFetch()

  /**
   * @description 拉当前登录者；未登录得到 null，不报错
   * @returns 请求完成后结束；结果写入共享状态 me
   */
  async function load(): Promise<void> {
    try {
      // 未登录时服务端回 204（无响应体），$fetch 解析出来是 undefined 而不是 null，这里必须兜底：
      // 否则 isLoggedIn（me !== null）会把未登录判成已登录，后台界面就会在没登录的情况下渲染出来
      me.value = (await requestFetch<AdminSession | null>('/api/admin/me')) ?? null
    } catch {
      me.value = null
    } finally {
      loaded.value = true
    }
  }

  /**
   * @description 退出：清 cookie、清内存登录态、回登录页
   * @returns 请求与跳转完成后结束
   */
  async function logout(): Promise<void> {
    await $fetch('/api/admin/logout', { method: 'POST' }).catch(() => null)
    me.value = null
    await navigateTo('/admin/login')
  }

  const isSuper = computed(() => me.value?.role === 'super_admin')
  // 用 != null 同时排除 null 与 undefined，理由见 load()
  const isLoggedIn = computed(() => me.value != null)

  return { me, loaded, isSuper, isLoggedIn, load, logout }
}
