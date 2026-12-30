// @description 全站导航项（PC 页头 / 移动底部 TabBar / 页脚）与「当前是否高亮」的判断，网站与 App（__APP_BUILD__）各一套
// @see ../components/global/SiteHeader.vue、TabBar.vue、SiteFooter.vue
// 2026-12-30 用户定的 App 导航：主页 / 学习 / 题库 / 服务器（知识点与网页后台不进 App）。
// App 里没有「版本发布页」：原来的发布入口直接指向 GitHub 仓库（用户 2026-12-30 定，仓库之后要开源）。
// 2026-12-30 用户又要求网页底部导航加一个「GitHub」：网页与 App 的底部导航都是 5 项，最后一项是 GitHub（外部地址，TabBar / 页脚按外链新开页渲染）。
import { REPO_URL } from './site-links'

export interface NavItem {
  label: string
  /** 站内路径，或完整的外部地址（以 http 开头，页脚按外链新开页渲染） */
  to: string
}

export interface TabItem extends NavItem {
  /** data-tab 用的短名（aria 与样式钩子） */
  tab: string
  /** 图标精灵里的 id（不带 #） */
  icon: string
}

export function getNav(): { navItems: NavItem[]; tabItems: TabItem[]; footerItems: NavItem[] } {
  if (__APP_BUILD__) {
    return {
      navItems: [
        { label: '首页', to: '/' },
        { label: '学习', to: '/hub' },
        { label: '题库', to: '/app/banks' },
        { label: '服务器', to: '/app/servers' },
      ],
      tabItems: [
        { label: '主页', to: '/', tab: 'home', icon: 'i-home' },
        { label: '学习', to: '/hub', tab: 'hub', icon: 'i-book' },
        { label: '题库', to: '/app/banks', tab: 'banks', icon: 'i-upload' },
        // 服务器用 i-code（与首页「更多」里的「服务器管理」同一个图标）；i-globe 留给 GitHub
        { label: '服务器', to: '/app/servers', tab: 'servers', icon: 'i-code' },
        { label: 'GitHub', to: REPO_URL, tab: 'github', icon: 'i-globe' },
      ],
      footerItems: [
        { label: '学习', to: '/hub' },
        { label: '题库', to: '/app/banks' },
        { label: '服务器', to: '/app/servers' },
        { label: 'GitHub', to: REPO_URL },
      ],
    }
  }
  return {
    navItems: [
      { label: '首页', to: '/' },
      { label: '学习', to: '/hub' },
      { label: '后台', to: '/admin' },
      { label: '发布', to: '/release' },
    ],
    tabItems: [
      { label: '主页', to: '/', tab: 'home', icon: 'i-home' },
      { label: '学习', to: '/hub', tab: 'hub', icon: 'i-book' },
      { label: '发布', to: '/release', tab: 'publish', icon: 'i-download' },
      { label: '后台', to: '/admin', tab: 'admin', icon: 'i-gear' },
      { label: 'GitHub', to: REPO_URL, tab: 'github', icon: 'i-globe' },
    ],
    footerItems: [
      { label: '学习', to: '/hub' },
      { label: '后台', to: '/admin' },
      { label: '发布', to: '/release' },
      { label: 'GitHub', to: REPO_URL },
    ],
  }
}

/**
 * @description 某个导航项在当前路径下是否算「当前页」
 * @param to 导航目标
 * @param path 当前路由路径（不含查询串）
 */
export function isNavCurrent(to: string, path: string): boolean {
  const target = to.split('?')[0]
  if (target === '/') return path === '/'
  // 「学习」带着三个科目页（答题 / 背诵 / 知识点）一起高亮
  if (target === '/hub') return path === '/hub' || /^\/(quiz|recite|knowledge)\//.test(path)
  // App 的题库管理页：以 /app/banks 开头
  return path === target || path.startsWith(target + '/')
}

/** 移动页头显示的页面名（按路径判断；不认识的返回空） */
export function getPageName(path: string): string {
  if (path === '/') return '首页'
  if (path === '/hub') return '学习'
  if (path === '/release') return '发布'
  if (path === '/app/banks') return '题库'
  if (path === '/app/servers') return '服务器'
  if (path === '/admin/login') return '后台登录'
  if (path === '/admin') return '后台'
  if (path.startsWith('/quiz/')) return '答题'
  if (path.startsWith('/recite/')) return '背诵'
  if (path.startsWith('/knowledge/')) return '知识点'
  return ''
}
