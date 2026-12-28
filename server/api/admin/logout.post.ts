// @description 退出登录：清 zj_admin cookie
// @see ../../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  deleteCookie(event, COOKIE_NAME, { path: '/' })
  return { ok: true }
})
