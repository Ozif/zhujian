// @description 当前登录管理员信息（后台加载时判断登录态与角色；未登录返回 null 而非报错）
// 注意：处理函数返回 null 时 HTTP 状态是 204 No Content，前端 $fetch / useRequestFetch 会解析成 undefined 而不是 null。
// 所以前端判断登录态必须写「me.value != null」或先「?? null」，不能用「!== null」（曾因此把未登录误判成已登录）
// @see ../quiz-v2-目录树.md
export default defineEventHandler((event) => {
  const auth = requireAuth(event)
  if (auth instanceof Error) return null
  return auth
})
