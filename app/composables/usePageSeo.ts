// @description 页面 SEO：一次调用给页面配齐标题、描述、规范链接（canonical）、分享卡片（OG / Twitter Card）、robots 与结构化数据。
//              对标旧站的 usePageSeo，站点地址与站点名取自 nuxt.config.ts 的 site（nuxt-site-config），页面里不要写死域名
// @see ../../quiz-v2-目录树.md；全站除后台外的页面都走这里，改 SEO 规则只改这一个文件
import type { ComputedRef, Ref } from 'vue'

/** 面包屑的一项（结构化数据用）：name 是显示的文字；path 是站内路径，省略表示当前页（没有链接） */
export interface SeoCrumb {
  name: string
  path?: string
}

/** 可以直接给值，也可以给「以后还会变」的值（响应式 ref 或函数），例如科目名要等接口回来才知道 */
export type SeoValue<T> = T | Ref<T> | ComputedRef<T> | (() => T)

export interface PageSeoOptions {
  /** 页面标题，不含站点名（模板会自动补「· 竹简学习台」） */
  title: SeoValue<string>
  /** 页面描述：搜索结果和分享卡片上显示的那两三行，写清楚这一页有什么，建议 50～120 个字 */
  description: SeoValue<string>
  /** 规范链接的站内路径（不含域名）。默认取当前路由的路径 + 查询串；
   *  同一内容有多个地址时（如 /hub?mode=quiz / recite / knowledge）传一个固定值，把权重归到一个地址上 */
  path?: SeoValue<string>
  /** 分享卡片上的标题。默认是「页面标题 · 站点名」；首页这种标题里已经带站点名的，可以传与标题相同的值 */
  ogTitle?: SeoValue<string>
  /** 标题不套「· 竹简学习台」后缀（首页自己已经带了站点名） */
  bareTitle?: boolean
  /** 禁止搜索引擎收录：后台、本地题库、错误页 */
  noindex?: boolean
  /** 面包屑，从首页开始到当前页，用来生成 BreadcrumbList 结构化数据（与页面上显示的面包屑保持一致） */
  breadcrumbs?: SeoValue<SeoCrumb[]>
  /** 额外的结构化数据（对象或数组），合并进本页的 @graph */
  schema?: SeoValue<Record<string, unknown> | Record<string, unknown>[] | null>
}

/**
 * @description 把「值 / ref / 函数」三种写法统一成当前值
 * @param value 页面传入的任意一种写法
 * @returns 当前时刻的值
 */
function resolve<T>(value: SeoValue<T>): T {
  if (typeof value === 'function') return (value as () => T)()
  if (typeof value === 'object' && value !== null && 'value' in value) return (value as Ref<T>).value
  return value as T
}

/**
 * @description 给当前页面配置全部 SEO 信息。必须在页面的 setup 顶层调用（内部用的是 useHead / useSeoMeta / useRoute）
 * @param options 见 PageSeoOptions
 * @returns 无返回值
 * @see nuxt.config.ts 的 site.url / site.name；app.head.titleTemplate
 */
export function usePageSeo(options: PageSeoOptions): void {
  const pageTitle = computed(() => resolve(options.title))

  // App 构建只保留页面标题：没有搜索引擎，规范链接 / 分享卡片 / 结构化数据都没有意义；
  // 而且 useSiteConfig 由 @nuxtjs/sitemap 模块提供，App 构建不装它（App 里调它会抛「is not defined」，整个页面渲染失败——第一个 APK 白屏的真因）
  if (__APP_BUILD__) {
    useHead({ title: pageTitle, titleTemplate: options.bareTitle ? '%s' : undefined })
    return
  }

  const route = useRoute()
  // 站点地址与站点名：服务端取自 nuxt.config.ts（或环境变量 NUXT_SITE_URL / NUXT_SITE_NAME），客户端水合时沿用同一份
  const site = useSiteConfig()
  const siteName = computed(() => site.name || '竹简学习台')
  const siteUrl = computed(() => String(site.url || '').replace(/\/+$/, ''))

  const description = computed(() => resolve(options.description))

  // 分享卡片 / 结构化数据用的完整标题：标题里已经有站点名就不再补
  const fullTitle = computed(() => {
    if (options.ogTitle !== undefined) return resolve(options.ogTitle)
    if (options.bareTitle || pageTitle.value.includes(siteName.value)) return pageTitle.value
    return `${pageTitle.value} · ${siteName.value}`
  })

  // 规范链接：站内路径拼上站点地址。默认取当前路由的路径 + 查询串（fullPath 自带，去掉 # 后面的锚点）
  const canonical = computed(() => {
    let path = route.fullPath.replace(/#.*$/, '')
    if (options.path !== undefined) path = resolve(options.path)
    if (!path.startsWith('/')) path = '/' + path
    return siteUrl.value + path
  })

  // 分享卡片图：1200×630，用站点根下的 og-image.jpg（放在 public/，各页面共用一张；生成方式见 public/README.md）
  const ogImage = computed(() => `${siteUrl.value}/og-image.jpg`)
  // 页面自己要求不收录（后台 / 本地题库 / 错误页），或者整个站被标记为不可收录（测试环境），都给 noindex
  let robots = 'index, follow, max-image-preview:large'
  if (options.noindex || site.indexable === false) robots = 'noindex, nofollow, noarchive'

  useHead({
    title: pageTitle,
    titleTemplate: options.bareTitle ? '%s' : undefined,
    link: [{ rel: 'canonical', href: canonical }],
  })

  useSeoMeta({
    description,
    ogTitle: fullTitle,
    ogDescription: description,
    ogType: 'website',
    ogSiteName: siteName,
    ogLocale: 'zh_CN',
    ogUrl: canonical,
    ogImage: ogImage,
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: '竹简学习台 · 题库 · 背诵 · 知识点',
    twitterCard: 'summary_large_image',
    twitterImage: ogImage,
    twitterTitle: fullTitle,
    twitterDescription: description,
    robots,
  })

  // 结构化数据：WebSite（整站）+ WebPage（当前页）+ BreadcrumbList（有面包屑时）+ 页面额外给的
  const jsonLd = computed(() => {
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl.value}/#website`,
        url: `${siteUrl.value}/`,
        name: siteName.value,
        description: '按科目在线答题、简答题背诵、下载知识点资料；支持导入本地题库离线练习。',
        inLanguage: 'zh-CN',
      },
      {
        '@type': 'WebPage',
        '@id': `${canonical.value}#webpage`,
        url: canonical.value,
        name: fullTitle.value,
        description: description.value,
        isPartOf: { '@id': `${siteUrl.value}/#website` },
        inLanguage: 'zh-CN',
      },
    ]

    const crumbs = options.breadcrumbs !== undefined ? resolve(options.breadcrumbs) : []
    if (crumbs.length > 0) {
      const items: Record<string, unknown>[] = []
      for (let i = 0; i < crumbs.length; i++) {
        const item: Record<string, unknown> = { '@type': 'ListItem', position: i + 1, name: crumbs[i].name }
        // 最后一级是当前页；只有带了路径的才给链接
        if (crumbs[i].path !== undefined) item.item = siteUrl.value + crumbs[i].path
        items.push(item)
      }
      graph.push({ '@type': 'BreadcrumbList', itemListElement: items })
    }

    if (options.schema !== undefined) {
      const extra = resolve(options.schema)
      if (Array.isArray(extra)) {
        for (const item of extra) graph.push(item)
      } else if (extra !== null) {
        graph.push(extra)
      }
    }

    // 数据里如果出现「</script>」会把脚本标签提前结束，把 < 转义掉
    return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')
  })

  useHead(() => ({
    script: [{ type: 'application/ld+json', innerHTML: jsonLd.value }],
  }))
}
