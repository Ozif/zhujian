// @description 站点的对外链接。全站只有这一处定义，换地址只改这里
// @see ../components/global/TabBar.vue、SiteFooter.vue、../pages/index.vue（GitHub 入口）、./app-nav.ts（导航项）

/** GitHub 仓库地址（仓库之后要开源）。
 *  指向它的入口：网页首页 hero 的「GitHub」（2026-12-30 用户要求，原来是「进入后台」）、网页与 App 底部导航和页脚的「GitHub」；
 *  App 里没有版本发布页，原来发布页的入口也指向它（app-nav.ts 的 App 导航） */
export const REPO_URL = 'https://github.com/Ozif/quiz-v2'
