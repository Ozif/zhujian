# app/ — 前端

> Nuxt 4 的前端目录（Nuxt 4 把页面、组件等从项目根挪进了 `app/`）。**服务端渲染和浏览器水合，跑的都是这里的代码**——这一点决定了文末「改前端前要知道的几件事」。总览见根目录 [`MAP.md`](../MAP.md)。

## 目录一览

| 位置 | 管什么 | 详细文档 |
|---|---|---|
| `pages/` | 10 个页面文件 = 全部路由（PC 与手机共用一套；其中 2 个只在 App 构建里有） | [pages/README.md](pages/README.md) |
| `components/` | 29 个组件，按用途分 7 个子目录（其中 `app/` 下的 1 个只在 App 构建里有） | [components/README.md](components/README.md) |
| `composables/` | 15 个可组合函数，页面的逻辑都在这（其中 4 个只在 App 构建里有） | [composables/README.md](composables/README.md) |
| `layouts/` | 2 个布局外壳 | [layouts/README.md](layouts/README.md) |
| `assets/css/` | 4 个样式文件 | [assets/README.md](assets/README.md) |
| `middleware/` | 2 个路由守卫 | 本文下方 |
| `plugins/` | 1 个启动插件（只在 App 构建里有） | 本文下方 |
| `utils/` | 3 个：文本处理 + App 的导航配置与本地文件存储 | 本文下方 |
| `types/` | 1 个：构建期常量 `__APP_BUILD__` 的类型声明 | 本文下方 |
| `app.vue` | 根组件 | 本文下方 |
| `error.vue` | 全站错误页（404 / 500 等） | 本文下方 |

## 根文件

### `app.vue` — 根组件

模板只有五样：`<IconSprite />`（图标）、`<NuxtLayout><NuxtPage /></NuxtLayout>`（布局 + 页面）、`<UiToast />`（全局轻提示，所以各布局不用再放）、`<RewardModal />`（赞赏弹窗，开关是共享状态 `useState('reward-open')`，页脚与首页 hero 的入口都打开它）。脚本里调两个函数：`useGuofeng()` 负责路由切换后重跑设计稿动效（加载时机与原因见 [composables/README.md](composables/README.md#useguofengts--设计稿动效适配)）；`useWebMcpTools()` 把公开只读的 WebMCP 工具挂到全站（根组件在整个单页应用里只创建一次，所以只需在这里注册一次，见 [composables/README.md](composables/README.md#usewebmcpts--webmcp-工具注册)）。

`<html>` 上的主题属性（`data-gf-theme="ink"`、`data-gf-level="tihua"`）在 `nuxt.config.ts` 的 `htmlAttrs` 里；明暗模式 `data-mode` **故意不放在那里**，由 `nuxt.config.ts` 的首帧内联脚本设置。

**App 构建下不挂 WebMCP**：两个 WebMCP 函数包在 `if (!__APP_BUILD__)` 里——App 里没有浏览器 AI 代理这回事，`app.vue` 之外 App 还多一段启动逻辑，在 `plugins/app-init.client.ts`（见下）。

### `error.vue` — 全站错误页

页面出错（找不到路由的 404、服务端 500 等）时，Nuxt 用它替换整个 `app.vue`——所以它没有布局、页头页脚，只有一张纸面上的「页面不存在 / 页面出错了」+「回到首页」按钮（`clearError({ redirect: '/' })`）。带 `noindex`，错误页不会被收录；响应头另有一道 `X-Robots-Tag`（`server/plugins/robots-error.ts`）。网站图标、样式类（`c-wrap` / `gf-chapter` / `c-btn`）照常可用。

### `middleware/` — 路由守卫

Nuxt 约定：文件名就是中间件名，页面用 `definePageMeta({ middleware: '名字' })` 挂上。**它在页面组件 setup 之前执行**。前台页面是服务端渲染，守卫在服务端渲染阶段就会跑；**后台页是纯客户端渲染**（`nuxt.config.ts` 里 `/admin` 走 `ssr:false`，2026-12-28 用户要求「除了管理员后台其他的都上服务端渲染」，与旧站一致）——守卫只在客户端跑，未登录访问 `/admin` 时由客户端跳到登录页，页面壳本身是公开的，靠响应头 `X-Robots-Tag` 不被收录。

| 文件 | 挂在哪 | 做什么 |
|---|---|---|
| `admin-auth.ts` | `pages/admin/index.vue` | 内存里没有登录信息就向服务端确认一次（`useAdmin().load()`）；仍未登录 → 跳 `/admin/login` |
| `admin-guest.ts` | `pages/admin/login.vue` | 反过来：已经登录的人打开登录页，直接送进 `/admin` |

### `plugins/` — 启动插件

Nuxt 约定：`plugins/` 下的文件在应用启动时执行一次；文件名带 `.client` 后缀的只在浏览器 / WebView 里跑。

| 文件 | 做什么 |
|---|---|
| `app-init.client.ts` | **App 启动**（整个文件包在 `__APP_BUILD__` 里，网站构建时第一行就 return）。① 读入服务器列表与本地题库索引——插件里的 `await` 会让页面等这两步做完再挂载，所以首屏就有数据，不会先空一下再跳出来；② 只在原生壳里做的：收起启动屏（`onNuxtReady` 之后 + 1.5 秒保险）、读 App 版本号放进 `useState('app-info')`（发布页「本机版本」用）、状态栏文字颜色跟明暗模式、外链交给系统浏览器打开（重写 `window.open` + 拦截 `target="_blank"` 的链接；站内相对地址用默认服务器补全）。原生设置任何一步失败只 `console.warn`，不影响页面 |

### `utils/` — 工具函数

Nuxt 自动导入 `utils/` 下的导出，页面里直接写函数名。

| 文件 | 导出 | 说明 |
|---|---|---|
| `text.ts` | `withMath(text)` | 题干 / 选项 / 解析 / 答案的必经之路：保留换行、转义 HTML（防 XSS）、把 `$…$` 与 `$$…$$` 换成 `<span class="qz-math" data-tex="…">` 节点，之后由 KaTeX 渲染 |
| | `renderMarkdown(md)` | 更新日志用（内容来自管理员，视为可信）；外链统一新开页；渲染失败退化为 `<pre>` |
| `app-nav.ts` | `getNav()` | 全站导航配置，返回 `{ navItems, tabItems, footerItems }`（PC 页头 / 手机底部导航 / 页脚各一份）。**网站与 App 各一套**：App 页头是首页 · 学习 · 题库（`/app/banks`）· 服务器（`/app/servers`）；**手机底部导航与页脚的最后一项都是 GitHub**（网站与 App 都是 5 项，2026-12-30 用户要求加的；GitHub 是外部地址，`TabBar` / `SiteFooter` 渲染成新开页的 `<a>`）。页头、底部导航、页脚三个组件都从它取——**改导航项只改这一个文件** |
| `site-links.ts` | `REPO_URL` | GitHub 仓库地址，全站只有这一处定义：首页 hero 的「GitHub」、底部导航与页脚的「GitHub」、App 里替代版本发布页的入口都指向它。网站与 App 两个分支共用同一个文件，换地址只改这里 |
| | `isNavCurrent(to, path)` | 某个导航项在当前路径下算不算「当前页」（答题 / 背诵 / 知识点页都让「学习」高亮） |
| | `getPageName(path)` | 按路径推算页面名（手机页头中间显示的那个字） |
| `app-storage.ts` | `getAppStorage()` | **App 的本地文件存储**，三套实现按运行环境自动选（桌面壳 → 手机原生壳 → 浏览器）：桌面壳（Tauri，2027-01-02 加）用 `@tauri-apps/plugin-fs` 写 App 数据目录 `%APPDATA%\codes.ozif.quiz.desktop\`（权限只放行这个目录，见 `src-tauri/capabilities/default.json`；图片地址用 `convertFileSrc` 换成 `http://asset.localhost/…`）；手机原生壳里用 Capacitor Filesystem 写 `Directory.Data`（App 私有目录，随卸载删除；**不需要任何存储权限**，只有写公共目录 `Documents` / `ExternalStorage` 才要申请）；都不是（电脑浏览器预览）降级为 localStorage 模拟（前缀 `zhujian.appfs:`，只求逻辑一致、仍是 5MB）。返回 `{ readText, writeText, writeBinary, remove, list }`；`writeBinary(path, base64)` 写图片并返回能直接给 `<img>` 的地址；`remove` 连同同名的 `-assets` 图片目录一起删。写文件前先把父目录建好（两家插件都不会自动建——2026-12-30 真机「新建科目」报「写入本机文件失败」的真因）。失败一律返回 `Error`，提示里带插件给的原因（真机上看不了控制台，只能靠提示文字带出来） |
| | `makeLocalId(prefix)` | 生成本机 id（题库 / 科目 / 服务器用） |
| | `isNativeApp()` | 是否跑在手机原生壳里（看 `window.__ZJ_NATIVE__`，由 `plugins/app-init.client.ts` 打上标记） |
| | `isTauriShell()` | 是否跑在桌面壳里（官方 `isTauri()`，异步——`@tauri-apps/api` 是动态引入的，网站构建不会把它打进产物） |

### `types/` — 类型声明

| 文件 | 做什么 |
|---|---|
| `app-build.d.ts` | 声明构建期常量 `__APP_BUILD__`（由 `nuxt.config.ts` 的 `vite.define` 注入）。只是让 TypeScript 不报「找不到名字」，没有运行时代码 |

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
8. **前后端共用的代码**不放 `app/` 也不放 `server/`，放项目根目录的 [`shared/`](../shared/README.md)（Nuxt 4 约定，两端都能引用，方向上谁也不依赖谁）。目前有 WebMCP 的工具定义（`utils/webmcp-tools.ts`）和题库结构校验器（`utils/bank-validate.ts` 的 `validateBankPayload`，后台上传、浏览器本地题库导入、App 本地导入三处共用；2026-12-30 从 `server/utils/validate.ts` 原样搬来）。
9. **同一套代码有两种构建：网站和 Android App**（根 README 的「App 形态」一节）。`npm run build:app` 时是纯客户端应用：没有服务端渲染、没有 sitemap 模块（也就没有 `useSiteConfig()`，调了页面直接白屏）。代码里用构建期常量 `__APP_BUILD__` 区分，三条硬规则：**模板里不能直接写它**（先 `const isApp = __APP_BUILD__`）；**挂在两种构建都有的页面（如学习页）上的 App 专属组件要用 `defineAsyncComponent`，条件里要直接写 `__APP_BUILD__`**（写成 `isApp ? …` 的话动态 `import` 消不掉，网站产物里会留下惰性 chunk），网站产物里才不含它的代码——`pages/app/*` 下的页面本身只在 App 构建里有，在它们里面直接 import 即可（现在唯一的 App 专属组件 `ImportBanksModal` 就是这样用的；学习页已经不挂任何 App 专属组件）；**App 专属的共享状态用模块级 `ref`**，不用 `useState`（App 里常在事件处理器、异步函数中访问，那里没有 Nuxt 上下文）。所以改功能时要问三层：PC 有没有、手机有没有、**App 里是不是也有对应物**——比如导航只有一处配置（`utils/app-nav.ts`），题库列表、科目、公告、发布记录这几个 composable 都是「网站走本站接口，App 走本机 / 服务器」的双实现。
