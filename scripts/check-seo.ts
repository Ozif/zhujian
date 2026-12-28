// @description SEO 自检脚本（开发期用）：对着正在运行的站点，抓每个公开页面服务端渲染出的 HTML，核对标题、描述、规范链接、分享卡片、
//              robots、结构化数据与 h1，再核对站点地图、robots.txt、不收录页面的 noindex、旧地址 301、分享图与图标
// 用法（先在项目根目录启动站点，再在项目根目录执行）：
//   npm run check:seo                       默认连 http://localhost:3111
//   BASE_URL=http://127.0.0.1:3000 npm run check:seo
// 验证内容（任何一项失败，退出码为 1）：
//   ① robots.txt：可访问、屏蔽了 /api/、声明了站点地图地址
//   ② 站点地图：包含首页 / 学习页 / 发布页 / 全部有内容的科目页，不含后台与本地题库页，地址都是绝对地址且域名一致
//   ③ 每个公开页面：标题唯一且长度合适、有描述、canonical = 站点地址 + 路径、og:title / og:description / og:image / og:url /
//      twitter:card 齐全、robots 为 index、h1 数量正确、JSON-LD 能解析且含 WebSite + WebPage（首页之外还有 BreadcrumbList）、
//      指向后台的链接都带 nofollow
//   ④ 不收录的页面：后台两页、本地题库两页、404 页——<meta name="robots"> 含 noindex，响应头带 X-Robots-Tag
//   ⑤ 旧地址 301：/quiz /recite /knowledge → 对应的学习页，/admin/dashboard → /admin
//   ⑥ 分享图与图标：/og-image.jpg 是 1200×630，/favicon.svg、/favicon-96.png、/apple-touch-icon.png、/favicon.ico 可访问且尺寸正确
// @see ../quiz-v2-目录树.md；页面上的 SEO 信息由 app/composables/usePageSeo.ts 统一生成，规则要改先改那里
const BASE = (process.env.BASE_URL ?? 'http://localhost:3111').replace(/\/$/, '')

const failures: string[] = []

/**
 * @description 记一项检查结果
 * @param ok 是否通过
 * @param label 这一项叫什么
 * @param detail 失败时附带的上下文
 */
function check(ok: boolean, label: string, detail?: unknown): void {
  if (ok) {
    console.log(`  通过  ${label}`)
    return
  }
  failures.push(label)
  const extra = detail === undefined ? '' : ' —— ' + JSON.stringify(detail).slice(0, 300)
  console.log(`  失败  ${label}${extra}`)
}

/** 一次请求的结果 */
interface Response {
  status: number
  headers: Headers
  text: string
}

/**
 * @description 请求站内的一个地址。不自动跟随跳转（要核对 301 / 302），按浏览器的习惯带上 Accept: text/html
 * @param path 站内路径
 * @param accept 期望的响应类型，默认 HTML
 * @returns 状态码、响应头、正文
 */
async function request(path: string, accept = 'text/html'): Promise<Response> {
  const res = await fetch(BASE + path, { redirect: 'manual', headers: { Accept: accept } })
  return { status: res.status, headers: res.headers, text: await res.text() }
}

/** 把 HTML 里转义的几个字符还原 */
function decode(value: string): string {
  return value
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x2F;/g, '/')
}

/**
 * @description 取标签属性字符串里某个属性的值
 * @param attrs 标签内部的属性串（不含尖括号）
 * @param name 属性名
 * @returns 属性值；没有这个属性时返回 null
 */
function attr(attrs: string, name: string): string | null {
  const m = attrs.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i'))
  if (!m) return null
  return decode(m[1] !== undefined ? m[1] : m[2])
}

/** 从一段 HTML 里整理出来的 SEO 要素 */
interface PageHead {
  title: string
  metas: Record<string, string>
  canonical: string | null
  h1s: string[]
  jsonLd: unknown[]
  adminLinksWithoutNofollow: number
  lang: string | null
}

/**
 * @description 从服务端渲染出的 HTML 里读出与 SEO 有关的要素
 * @param html 页面源码
 * @returns 标题、全部 meta、canonical、h1 文字、JSON-LD 对象、不带 nofollow 的后台链接数、html 的 lang
 */
function readHead(html: string): PageHead {
  const out: PageHead = { title: '', metas: {}, canonical: null, h1s: [], jsonLd: [], adminLinksWithoutNofollow: 0, lang: null }

  const htmlTag = html.match(/<html\b([^>]*)>/i)
  if (htmlTag) out.lang = attr(htmlTag[1], 'lang')

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (title) out.title = decode(title[1]).trim()

  for (const m of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const key = attr(m[1], 'name') ?? attr(m[1], 'property')
    if (key === null) continue
    const content = attr(m[1], 'content')
    if (content !== null && out.metas[key] === undefined) out.metas[key] = content
  }

  const canonical = html.match(/<link\b([^>]*)>/gi)?.find(tag => attr(tag.slice(5, -1), 'rel') === 'canonical')
  if (canonical) out.canonical = attr(canonical.slice(5, -1), 'href')

  for (const m of html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)) {
    out.h1s.push(decode(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
  }

  for (const m of html.matchAll(/<script\b([^>]*)\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      out.jsonLd.push(JSON.parse(m[2]))
    } catch {
      out.jsonLd.push({ error: 'JSON 解析失败' })
    }
  }

  for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
    const href = attr(m[1], 'href')
    if (href !== '/admin') continue
    const rel = attr(m[1], 'rel')
    if (rel === null || !/\bnofollow\b/.test(rel)) out.adminLinksWithoutNofollow++
  }

  return out
}

/** 读 JPEG 的宽高（找 SOF 帧头） */
function jpegSize(buf: Buffer): { width: number; height: number } | null {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let offset = 2
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) { offset++; continue }
    const marker = buf[offset + 1]
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrame) return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) }
    offset += 2 + buf.readUInt16BE(offset + 2)
  }
  return null
}

/** 读 PNG 的宽高（IHDR 块） */
function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** 结构化数据里的全部 @type（顶层或 @graph 里） */
function schemaTypes(obj: unknown): string[] {
  const node = obj as { '@type'?: string; '@graph'?: Array<{ '@type'?: string }> }
  if (Array.isArray(node['@graph'])) return node['@graph'].map(g => g['@type'] ?? '')
  return node['@type'] ? [node['@type']] : []
}

// ===================== ① robots.txt =====================
console.log('\n[① robots.txt]')
const robotsRes = await request('/robots.txt', 'text/plain')
check(robotsRes.status === 200 && robotsRes.text.startsWith('User-agent:'), 'GET /robots.txt 返回文本', { status: robotsRes.status })
check(/^Disallow: \/api\/$/m.test(robotsRes.text), '屏蔽了 /api/')
const sitemapLine = robotsRes.text.match(/^Sitemap: (\S+)\/sitemap\.xml$/m)
check(sitemapLine !== null, '声明了站点地图地址', robotsRes.text)
const siteUrl = sitemapLine ? sitemapLine[1] : ''

// ===================== ② 站点地图 =====================
console.log('\n[② 站点地图]')
const subjects: Array<{ code: string; counts: Record<string, { bank_count: number }> }> = await (await fetch(BASE + '/api/subjects')).json()
// 该被收录的全部页面：固定三页 + 有内容的科目页
const expectedPages: Array<{ path: string; intro: string }> = [
  { path: '/', intro: '首页' },
  { path: '/hub', intro: '学习页' },
  { path: '/release', intro: '发布页' },
]
for (const s of subjects) {
  for (const mode of ['quiz', 'recite', 'knowledge']) {
    if ((s.counts[mode]?.bank_count ?? 0) > 0) expectedPages.push({ path: `/${mode}/${s.code}`, intro: `科目页 ${s.code}（${mode}）` })
  }
}
// 不该被收录的页面
const hiddenPages: Array<{ path: string; intro: string; status: number; ssr?: boolean }> = [
  // 后台页是 CSR（ssr:false），服务端 HTML 里没有 meta，只核对响应头
  { path: '/admin/login', intro: '后台登录页', status: 200, ssr: false },
  { path: '/quiz/local', intro: '本地题库 · 答题', status: 200 },
  { path: '/recite/local', intro: '本地题库 · 背诵', status: 200 },
  { path: '/seo-check-not-found', intro: '404 页', status: 404 },
]

const sitemapRes = await request('/sitemap.xml', 'application/xml')
const sitemapLocs = [...sitemapRes.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => decode(m[1]))
check(sitemapRes.status === 200 && sitemapLocs.length > 0, 'GET /sitemap.xml 可访问', { status: sitemapRes.status })
const missingFromSitemap = expectedPages.filter(p => !sitemapLocs.includes(siteUrl + p.path)).map(p => p.path)
check(missingFromSitemap.length === 0, `站点地图包含全部 ${expectedPages.length} 个公开页面`, missingFromSitemap)
const unwantedInSitemap = sitemapLocs.filter(loc => /\/admin|\/local\//.test(loc))
check(unwantedInSitemap.length === 0, '站点地图里没有后台页面与本地题库页', unwantedInSitemap)
check(sitemapLocs.every(loc => loc.startsWith(siteUrl + '/')), '站点地图里的地址都是站点域名下的绝对地址', { siteUrl, sample: sitemapLocs.slice(0, 3) })
check(sitemapLocs.length === new Set(sitemapLocs).size, '站点地图里没有重复地址')
console.log(`  信息  站点地图共 ${sitemapLocs.length} 条：${sitemapLocs.map(l => l.replace(siteUrl, '')).join('  ')}`)

// ===================== ③ 公开页面逐页核对 =====================
console.log('\n[③ 公开页面]')
const titles = new Map<string, string>()
for (const page of expectedPages) {
  console.log(`  —— ${page.intro} ${page.path}`)
  const res = await request(page.path)
  if (res.status !== 200) { check(false, `${page.path} 返回 200`, { status: res.status }); continue }
  const head = readHead(res.text)

  // 标题：唯一、长度合适（中文字算一个字，超过 32 个字搜索结果里会被截断）
  const titleLength = [...head.title].length
  check(head.title.length > 0 && titleLength <= 32, `标题「${head.title}」非空且不超过 32 个字`, titleLength)
  const duplicated = titles.get(head.title)
  check(duplicated === undefined, `标题「${head.title}」没有和别的页面重复`, duplicated ? `与 ${duplicated} 重复` : undefined)
  titles.set(head.title, page.path)

  // 描述：有、长度合适（搜索结果一般显示 80 个字以内）
  const description = head.metas.description ?? ''
  const descriptionLength = [...description].length
  check(descriptionLength >= 20 && descriptionLength <= 160, `描述 ${descriptionLength} 个字，在 20～160 之间`, descriptionLength)

  // 规范链接：站点地址 + 本页路径（学习页的三个模式统一指到 /hub）
  const expectedCanonical = siteUrl + page.path
  check(head.canonical === expectedCanonical, `canonical = ${expectedCanonical}`, head.canonical)

  // 分享卡片
  check((head.metas['og:title'] ?? '').length > 0, 'og:title 存在')
  check(head.metas['og:description'] === description, 'og:description 与描述一致')
  check(head.metas['og:url'] === expectedCanonical, 'og:url 与 canonical 一致', head.metas['og:url'])
  check(head.metas['og:image'] === `${siteUrl}/og-image.jpg`, 'og:image 指向站点域名下的 og-image.jpg', head.metas['og:image'])
  check(head.metas['twitter:card'] === 'summary_large_image', 'twitter:card = summary_large_image', head.metas['twitter:card'])

  // robots：公开页面必须允许收录
  check((head.metas.robots ?? '').startsWith('index'), `robots = ${head.metas.robots}`)

  // 语言
  check(head.lang === 'zh-CN', '<html lang="zh-CN">', head.lang)

  // h1：首页是 PC / 手机两套 DOM 都渲染（CSS 二选一显示），所以有两个文字相同的 h1；其余页面恰好一个
  if (page.path === '/') {
    check(head.h1s.length === 2 && head.h1s[0] === head.h1s[1], `首页两个 h1（PC / 手机两套 DOM）文字相同`, head.h1s)
  } else {
    check(head.h1s.length === 1, `恰好一个 h1「${head.h1s[0] ?? ''}」`, head.h1s)
  }

  // 结构化数据：恰好一段 JSON-LD，含 WebSite + WebPage，首页之外还要有 BreadcrumbList；WebPage 的 url 就是本页
  const ld = head.jsonLd[0] as { error?: string; '@graph'?: Array<Record<string, unknown>> } | undefined
  const types = head.jsonLd.length > 0 ? schemaTypes(head.jsonLd[0]) : []
  check(head.jsonLd.length === 1 && ld !== undefined && ld.error === undefined, 'JSON-LD 恰好一段且能解析', { count: head.jsonLd.length, error: ld?.error })
  check(types.includes('WebSite') && types.includes('WebPage'), 'JSON-LD 含 WebSite 与 WebPage', types)
  if (page.path !== '/') check(types.includes('BreadcrumbList'), 'JSON-LD 含 BreadcrumbList', types)
  const webPage = ld?.['@graph']?.find(g => g['@type'] === 'WebPage')
  check(webPage?.url === expectedCanonical, 'JSON-LD 里 WebPage 的 url 与 canonical 一致', webPage?.url)

  // 指向后台的链接必须带 nofollow
  check(head.adminLinksWithoutNofollow === 0, '指向 /admin 的链接都带 nofollow', head.adminLinksWithoutNofollow)
}

// ===================== ④ 不收录的页面 =====================
console.log('\n[④ 不收录的页面]')
for (const page of hiddenPages) {
  const res = await request(page.path)
  if (res.status !== page.status) { check(false, `${page.intro} ${page.path} 返回 ${page.status}`, { status: res.status }); continue }
  const header = res.headers.get('x-robots-tag') ?? ''
  check(header.includes('noindex'), `${page.intro}：响应头 X-Robots-Tag 含 noindex`, header)
  // 后台页是 CSR（nuxt.config.ts 里 ssr:false）：服务端只回应用壳，<meta name="robots"> 要等客户端渲染后才出现，
  // 所以这里只核对响应头；其余页面仍是服务端渲染，meta 直接在 HTML 里
  if (page.ssr === false) continue
  const head = readHead(res.text)
  check((head.metas.robots ?? '').includes('noindex'), `${page.intro}：meta robots 含 noindex`, head.metas.robots)
}
// 后台页是 CSR（ssr:false）：服务端返回应用壳（200），登录守卫在客户端跑，未登录时由客户端跳到 /admin/login
const adminRes = await request('/admin')
check(adminRes.status === 200 && adminRes.text.includes('__nuxt'), 'GET /admin 返回 CSR 应用壳（200）', { status: adminRes.status })
check((adminRes.headers.get('x-robots-tag') ?? '').includes('noindex'), 'GET /admin 的响应带 X-Robots-Tag: noindex', adminRes.headers.get('x-robots-tag'))
const apiRes = await request('/api/subjects', 'application/json')
check((apiRes.headers.get('x-robots-tag') ?? '').includes('noindex'), '接口响应带 X-Robots-Tag: noindex', apiRes.headers.get('x-robots-tag'))
// 404 页：中文文案、带 noindex，不是 Nuxt 自带的英文页（只看可见文字，脚本里的数据载荷带着原始的错误信息，不算）
const notFoundVisible = (await request('/seo-check-not-found')).text.replace(/<script[\s\S]*?<\/script>/g, '')
check(!/Page not found/.test(notFoundVisible) && /<h1\b[^>]*>页面不存在<\/h1>/.test(notFoundVisible), '404 页是自定义的中文页面')

// ===================== ⑤ 旧地址 301 =====================
console.log('\n[⑤ 旧地址 301]')
const redirects: Array<[string, string]> = [
  ['/quiz', '/hub?mode=quiz'],
  ['/recite', '/hub?mode=recite'],
  ['/knowledge', '/hub?mode=knowledge'],
  ['/admin/dashboard', '/admin'],
]
for (const [from, to] of redirects) {
  const res = await request(from)
  check(res.status === 301 && res.headers.get('location') === to, `${from} → 301 → ${to}`, { status: res.status, location: res.headers.get('location') })
}

// ===================== ⑥ 分享图与图标 =====================
console.log('\n[⑥ 分享图与图标]')
const ogBuf = Buffer.from(await (await fetch(BASE + '/og-image.jpg')).arrayBuffer())
const ogSize = jpegSize(ogBuf)
check(ogSize?.width === 1200 && ogSize.height === 630, `/og-image.jpg 是 1200×630（${Math.round(ogBuf.length / 1024)} KB）`, ogSize)
const icon96 = pngSize(Buffer.from(await (await fetch(BASE + '/favicon-96.png')).arrayBuffer()))
check(icon96?.width === 96 && icon96.height === 96, '/favicon-96.png 是 96×96', icon96)
const touchIcon = pngSize(Buffer.from(await (await fetch(BASE + '/apple-touch-icon.png')).arrayBuffer()))
check(touchIcon?.width === 180 && touchIcon.height === 180, '/apple-touch-icon.png 是 180×180', touchIcon)
// ico 文件头：2 字节保留位、2 字节类型（1 = 图标，小端）、2 字节图片数量；这里只嵌了一张 PNG，数据从第 22 字节开始
const icoBuf = Buffer.from(await (await fetch(BASE + '/favicon.ico')).arrayBuffer())
const icoIsPngAt22 = icoBuf.subarray(22, 30).toString('hex') === '89504e470d0a1a0a'
const icoSize = icoIsPngAt22 ? pngSize(icoBuf.subarray(22)) : null
const icoHeaderOk = icoBuf[0] === 0 && icoBuf[1] === 0 && icoBuf[2] === 1 && icoBuf[3] === 0 && icoBuf[4] === 1 && icoBuf[5] === 0
check(icoHeaderOk && icoSize?.width === 48 && icoSize.height === 48, '/favicon.ico 是含 48×48 图标的合法 ico 文件', icoSize)
const svgRes = await fetch(BASE + '/favicon.svg')
const svgText = await svgRes.text()
check(svgRes.status === 200 && svgText.includes('<svg') && svgText.includes('竹'), '/favicon.svg 可访问')
// 页面 head 里声明了图标
const homeHtml = (await request('/')).text
const iconLinks = [...homeHtml.matchAll(/<link\b([^>]*)>/gi)].map(m => m[1]).filter(a => attr(a, 'rel') === 'icon' || attr(a, 'rel') === 'apple-touch-icon')
check(iconLinks.length >= 3, '首页 <head> 里声明了 SVG / PNG / ico 图标与 apple-touch-icon', iconLinks.length)

// ===================== ⑦ 图片缓存 =====================
console.log('\n[⑦ 图片缓存（7 天）]')
// public/ 下的全部图片与图标（缓存头来自 nuxt.config.ts 的 routeRules）；
// 题图接口 /api/media/** 的缓存头写在 server/api/media/[id]/[...path].get.ts 里，这里没有现成的图片文件可测，跳过
const imagePaths = [
  '/img/zs1.png',
  '/img/icons.svg',
  '/img/photo-1570480046595-d53806a65255.jpg',
  '/img/photo-1577199019410-0d4567e04117.jpg',
  '/img/photo-1558299244-f4bb4dd735b2.jpg',
  '/favicon.svg',
  '/favicon-96.png',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/og-image.jpg',
]
for (const p of imagePaths) {
  const res = await fetch(BASE + p, { method: 'HEAD' })
  const cacheControl = res.headers.get('cache-control') ?? ''
  check(res.status === 200 && cacheControl.includes('max-age=604800'), `${p} 带 7 天缓存（Cache-Control: ${cacheControl || '无'}）`, { status: res.status })
}

// ===================== 汇总 =====================
console.log(`\n${failures.length === 0 ? '全部通过' : `有 ${failures.length} 项未通过：`}`)
for (const f of failures) console.log(`  - ${f}`)
process.exit(failures.length === 0 ? 0 : 1)
