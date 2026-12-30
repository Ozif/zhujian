// @description App 启动插件（只在 App 构建生效）：读入服务器列表与本地题库索引；原生壳设置（启动屏 / 状态栏随明暗 / 外链与 GitHub 链接用系统浏览器打开）
// @see ../composables/useAppServers.ts、../composables/useAppLibrary.ts、../../../capacitor.config.ts
// 整个文件包在 __APP_BUILD__ 里：网站构建时编译成 `if (false) return`，下面引用的 Capacitor 插件不会进网站产物。
// 插件里的 await 会让页面等这几步做完再挂载：首屏就能拿到服务器与题库数据，不会先空一下再跳出来。
// App 里没有版本发布页（用户 2026-12-30 定）：原来的发布入口直接指向 GitHub 仓库，不需要读本机版本号，所以不再依赖 @capacitor/app。

/** 是否跑在原生壳里；是的话顺手给 window 打上标记（app-storage 的 isNativeApp 靠它判断） */
async function detectNative(): Promise<boolean> {
  try {
    const { Capacitor } = await import('@capacitor/core')
    if (!Capacitor.isNativePlatform()) return false
    window.__ZJ_NATIVE__ = true
    return true
  } catch {
    return false
  }
}

/** 状态栏文字颜色跟着明暗走：深色背景用浅色字，浅色背景用深色字 */
async function setupStatusBar(): Promise<void> {
  const { StatusBar, Style } = await import('@capacitor/status-bar')
  const apply = () => {
    const dark = document.documentElement.getAttribute('data-mode') === 'dark'
    StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {})
  }
  apply()
  // 明暗切换由 public/guofeng.js 改 <html data-mode>，这里盯着属性变化
  new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] })
}

/** 站内的相对地址（以 / 开头）在 App 里指的就是默认服务器上的资源，外链打开前补全；没有服务器时按官网站点补 */
function toAbsolute(href: string): string {
  if (!href || href.startsWith('#')) return href
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href
  const server = useAppServers().primary.value
  const origin = server ? server.url : 'https://quiz.ozif.codes'
  return origin + (href.startsWith('/') ? href : '/' + href)
}

/** 外链交给系统浏览器：WebView 里 window.open 与 target="_blank" 要么被拦、要么在应用内跳走后回不来 */
async function setupExternalLinks(): Promise<void> {
  const { Browser } = await import('@capacitor/browser')
  const open = (url: string) => { Browser.open({ url }).catch(() => {}) }
  window.open = ((url?: string | URL | null) => {
    const href = url ? toAbsolute(String(url)) : ''
    if (href) open(href)
    return null
  }) as typeof window.open
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented) return
    const target = event.target as HTMLElement | null
    const anchor = target?.closest?.('a') as HTMLAnchorElement | null
    if (!anchor) return
    const href = anchor.getAttribute('href') || ''
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return
    // 带 @click.prevent 的链接（如占位地址）事件对象上已被标记，上面已 return
    if (anchor.target === '_blank' || anchor.relList.contains('external')) {
      event.preventDefault()
      open(toAbsolute(href))
    }
  })
}

export default defineNuxtPlugin(async () => {
  if (!__APP_BUILD__) return

  const native = await detectNative()
  const servers = useAppServers()
  const library = useAppLibrary()
  await Promise.all([servers.load(), library.load()])

  if (!native) return

  try {
    // 页面挂载后收起启动屏（Capacitor 的启动屏会一直盖着，直到显式隐藏或超时）
    const { SplashScreen } = await import('@capacitor/splash-screen')
    onNuxtReady(() => { SplashScreen.hide().catch(() => {}) })
    // 保险：不管动效回调有没有跑，1.5 秒后一定收起
    setTimeout(() => { SplashScreen.hide().catch(() => {}) }, 1500)

    await Promise.all([setupStatusBar(), setupExternalLinks()])
  } catch (error) {
    // 原生设置只是锦上添花，任何一步失败都不能影响页面
    console.warn('[app-init] 原生设置失败', error)
  }
})
