// @description 出错响应（404 / 500 等）统一加响应头 X-Robots-Tag: noindex。
//              nuxt.config.ts 的 routeRules 只能给已知路径配响应头，配不到「随便哪个不存在的地址」，所以在这里兜底
// @see ../../quiz-v2-目录树.md；页面上的 noindex 由 app/error.vue 里的 usePageSeo() 给，这里是第二道
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('error', (_error, ctx) => {
    if (ctx?.event) setHeader(ctx.event, 'X-Robots-Tag', 'noindex, nofollow')
  })
})
