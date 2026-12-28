// @description robots.txt：按请求动态生成，站点地址与站点地图用同一个来源（nuxt.config.ts 的 site.url，可被环境变量 NUXT_SITE_URL 覆盖），
//              不用 public/ 里的静态文件——静态文件得把域名写死，换环境就会指向错的地址
// @see ../../quiz-v2-目录树.md；站点地图由 @nuxtjs/sitemap 提供（/sitemap.xml）
export default defineEventHandler((event) => {
  const site = useSiteConfig(event)
  setHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  setHeader(event, 'Cache-Control', 'public, max-age=3600')

  const lines: string[] = ['User-agent: *']
  if (site.indexable === false) {
    // 测试 / 预览环境：启动时设 NUXT_SITE_INDEXABLE=false，整个站都不许收录
    lines.push('Disallow: /')
  } else {
    lines.push('Allow: /')
    // 接口返回的是数据不是页面，不让爬虫把配额花在上面。
    // 后台页面故意不写在这里：它们靠页面里的 noindex 退出索引，在 robots.txt 里屏蔽了，爬虫反而读不到那个 noindex
    lines.push('Disallow: /api/')
  }
  const siteUrl = String(site.url || '').replace(/\/+$/, '')
  lines.push('', `Sitemap: ${siteUrl}/sitemap.xml`)
  return lines.join('\n') + '\n'
})
