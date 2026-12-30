# app/ — 前端

> Nuxt 4 的前端目录（Nuxt 4 把页面、组件等从项目根挪进了 `app/`）。**服务端渲染和浏览器水合，跑的都是这里的代码**——这一点决定了文末「改前端前要知道的几件事」。总览见根目录 [`MAP.md`](../MAP.md)。

## 目录一览

| 位置 | 管什么 | 详细文档 |
|---|---|---|
| `pages/` | 8 个页面文件 = 全部路由（PC 与手机共用一套） | [pages/README.md](pages/README.md) |
| `components/` | 24 个组件，按用途分 6 个子目录 | [components/README.md](components/README.md) |
| `composables/` | 11 个可组合函数，页面的逻辑都在这 | [composables/README.md](composables/README.md) |
| `layouts/` | 2 个布局外壳 | [layouts/README.md](layouts/README.md) |
| `assets/css/` | 4 个样式文件 | [assets/README.md](assets/README.md) |
| `middleware/` | 2 个路由守卫 | 本文下方 |
| `utils/` | 1 个文本处理文件 | 本文下方 |
| `app.vue` | 根组件 | 本文下方 |
| `error.vue` | 全站错误页（404 / 500 等） | 本文下方 |

## 根文件

### `app.vue` — 根组件

模板只有五样：`<IconSprite />`（图标）、`<NuxtLayout><NuxtPage /></NuxtLayout>`（布局 + 页面）、`<UiToast />`（全局轻提示，所以各布局不用再放）、`<RewardModal />`（赞赏弹窗，开关是共享状态 `useState('reward-open')`，页脚与首页 hero 的入口都打开它）。脚本里调两个函数：`useGuofeng()` 负责路由切换后重跑设计稿动效（加载时机与原因见 [composables/README.md](composables/README.md#useguofengts--设计稿动效适配)）；`useWebMcpTools()` 把公开只读的 WebMCP 工具挂到全站（根组件在整个单页应用里只创建一次，所以只需在这里注册一次，见 [composables/README.md](composables/README.md#usewebmcpts--webmcp-工具注册)）。

`<html>` 上的主题属性（`data-gf-theme="ink"`、`data-gf-level="tihua"`）在 `nuxt.config.ts` 的 `htmlAttrs` 里；明暗模式 `data-mode` **故意不放在那里**，由 `nuxt.config.ts` 的首帧内联脚本设置。

### `error.vue` — 全站错误页

页面出错（找不到路由的 404、服务端 500 等）时，Nuxt 用它替换整个 `app.vue`——所以它没有布局、页头页脚，只有一张纸面上的「页面不存在 / 页面出错了」+「回到首页」按钮（`clearError({ redirect: '/' })`）。带 `noindex`，错误页不会被收录；响应头另有一道 `X-Robots-Tag`（`server/plugins/robots-error.ts`）。网站图标、样式类（`c-wrap` / `gf-chapter` / `c-btn`）照常可用。

### `middleware/` — 路由守卫

Nuxt 约定：文件名就是中间件名，页面用 `definePageMeta({ middleware: '名字' })` 挂上。**它在页面组件 setup 之前执行**。前台页面是服务端渲染，守卫在服务端渲染阶段就会跑；**后台页是纯客户端渲染**（`nuxt.config.ts` 里 `/admin` 走 `ssr:false`，2026-12-28 用户要求「除了管理员后台其他的都上服务端渲染」，与旧站一致）——守卫只在客户端跑，未登录访问 `/admin` 时由客户端跳到登录页，页面壳本身是公开的，靠响应头 `X-Robots-Tag` 不被收录。

| 文件 | 挂在哪 | 做什么 |
|---|---|---|
| `admin-auth.ts` | `pages/admin/index.vue` | 内存里没有登录信息就向服务端确认一次（`useAdmin().load()`）；仍未登录 → 跳 `/admin/login` |
| `admin-guest.ts` | `pages/admin/login.vue` | 反过来：已经登录的人打开登录页，直接送进 `/admin` |

### `utils/` — 工具函数

Nuxt 自动导入 `utils/` 下的导出，页面里直接写函数名。

| 文件 | 导出 | 说明 |
|---|---|---|
| `text.ts` | `withMath(text)` | 题干 / 选项 / 解析 / 答案的必经之路：保留换行、转义 HTML（防 XSS）、把 `$…$` 与 `$$…$$` 换成 `<span class="qz-math" data-tex="…">` 节点，之后由 KaTeX 渲染 |
| | `renderMarkdown(md)` | 更新日志用（内容来自管理员，视为可信）；外链统一新开页；渲染失败退化为 `<pre>` |
| `site-links.ts` | `REPO_URL` | GitHub 仓库地址，全站只有这一处定义：首页 hero 的「GitHub」、底部导航与页脚的「GitHub」都指向它（2026-12-30 用户要求）。App 分支（`main-app`）里替代版本发布页的入口也用它，两个分支共用同一个文件，换地址只改这里 |

## 改前端前要知道的几件事

1. **同一份代码跑两遍**：setup 在服务端跑一次出 HTML，到浏览器再跑一次（水合），两次结果必须一致。所以：
   - `window` / `document` / `localStorage` 只能出现在 `onMounted`、`onNuxtReady`、事件回调里，或用 `import.meta.client` 判断；
   - 任何「直接改 DOM」的脚本都要等水合结束再跑（见 `composables/useGuofeng.ts`）；
   - 断点判断在服务端一律按 PC 输出（见 `composables/useBreakpoint.ts`）。
2. **组件按文件名自动导入**（`nuxt.config.ts` 里 `pathPrefix: false`）：`components/hub/ModeTabs.vue` 的标签是 `<ModeTabs>`，不是 `<HubModeTabs>`。文件名必须全局唯一；改文件名要全局搜标签。
3. **`composables/` 与 `utils/` 的导出也是自动导入**，不用写 import；只有类型需要 `import type`。
4. **页面 SEO 一律用 `usePageSeo({ title: () => …, description: () => … })`**，标题与描述写成函数——科目名是异步取回的，顶层一次性求值会拿到路由里的科目代码。它一次配齐标题、描述、规范链接、分享卡片、robots 与结构化数据；域名不在页面里写（见 [composables/README.md](composables/README.md#usepageseots--页面-seo)）。后台、本地题库、错误页传 `noindex: true`。
5. **分层约定**：页面（`pages/`）负责取数据、把 composables 和组件串起来；逻辑写在 composables；组件只展示和抛事件。页面之间不互相引用，组件不反过来 import 页面。
6. **样式**：类名沿用设计稿（`c-` 通用、`qz-` 答题、`rc-` 背诵、`kn-` 知识点、`adm-` 后台、`gf-` 国风装饰），日常改样式写 `assets/css/app.css`，不要改生成物 `design.css`（详见 [assets/README.md](assets/README.md)）。
7. **PC 与手机是同一套功能的两副形态，改了一端要同步改另一端**（`QuizSidebar` ↔ `QuizSettings`、后台左侧导航 ↔ 手机页签栏、页头与首页的两套 DOM……）。用户明确要求「双端同步」：去掉一个按钮、改一处文案、加一个入口，都要问一句「另一端是不是也该改」。分支点一共六处：`AdminShell.vue`、`UiModal.vue`、`SiteHeader.vue`、`pages/index.vue`、`pages/quiz/[subject].vue`、`pages/recite/[subject].vue`（搜 `isMobile`、`site-nav-`、`home-` 即可全部找到）。
8. **前后端共用的代码**不放 `app/` 也不放 `server/`，放项目根目录的 [`shared/`](../shared/README.md)（Nuxt 4 约定，两端都能引用，方向上谁也不依赖谁）。目前只有 WebMCP 的工具定义。
