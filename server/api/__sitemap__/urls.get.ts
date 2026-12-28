// @description 站点地图的数据源接口：@nuxtjs/sitemap 生成 /sitemap.xml 时会来取这个地址（nuxt.config.ts 的 sitemap.sources）。
//              只读，不碰数据；算哪些页面该收录的逻辑在 server/utils/sitemap.ts
// @see ../../quiz-v2-目录树.md
export default defineEventHandler(() => {
  return listSitemapEntries()
})
