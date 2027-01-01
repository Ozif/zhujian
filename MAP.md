# MAP.md — 竹简学习台 2.0 项目地图

> **这张地图解决一个问题：出了 bug，该去哪个目录的哪个文件。**
> 这里只指「大概位置」；每个目录自己还有一份 README，精确到文件、函数和常见坑，顺着下面的链接进去看。
> 全部文件的一行式职责清单（结构真源）在上一级的 [`quiz-v2-目录树.md`](../quiz-v2-目录树.md)。

---

## 一、项目是什么

一句话：**Nuxt 4 全栈项目**。`app/` 是前端（服务端渲染出 HTML → 浏览器水合 → 之后是单页应用），`server/` 是接口（Nitro），`data/` 是运行时数据（**题库 JSON 文件是唯一真源，SQLite 只做列表索引**）。前端与接口在同一个 node 进程、同一个端口里。

用熟悉的东西类比：相当于一个 express 项目——`server/api/` 是路由层，`server/utils/` 是 service 层，`app/` 是模板 + 前端 JS + CSS，`public/` 是静态目录；区别是页面由 Nuxt 在服务端先渲染一遍。

```text
浏览器
  │  HTTP（同一个端口）
  ▼
┌──────────────────────────── Nuxt 进程 ────────────────────────────┐
│                                                                    │
│  app/          前端                                                 │
│    pages/          路由 = 文件路径：/hub、/quiz/:subject、/admin …   │
│    layouts/        页面外壳：default（学生侧）/ admin（后台）        │
│    components/     页面积木：global / hub / quiz / recite /         │
│                    knowledge / admin                               │
│    composables/    页面逻辑：取题库、答题会话、本地题库、登录态、     │
│                    断点、动效                                       │
│    middleware/     路由守卫：进后台前先查登录                       │
│    assets/css/     样式：tokens → guofeng → design（生成物）→        │
│                    app（手写）                                      │
│    utils/          题干文本转安全 HTML + LaTeX                      │
│                                                                    │
│  server/       接口（Nitro）：文件路径 = 接口路径                     │
│                  server/api/banks/index.get.ts → GET /api/banks    │
│    api/            30 个接口：参数校验 + 权限 + 编排 + 审计 + 状态码  │
│    routes/         不在 /api 下的路由：/.well-known/webmcp 清单      │
│    utils/          数据层：索引库 / 文件读写 / 同步索引 / 登录 /   │
│                    科目种子 / WebMCP 清单                          │
│                                                                    │
│  shared/       前后端共用：WebMCP 的 19 个工具定义、题库结构校验器 │
│                                                                    │
│  data/         运行时数据：题库 JSON · 知识点 PDF · 安装包 ·          │
│                index.db（索引）· .auth-secret（会话密钥）            │
└────────────────────────────────────────────────────────────────────┘
  （不参与运行）
  scripts/      开发期工具：migrate.ts 建库 · gen-design-css.mjs 从设计稿生成样式 ·
                check-webmcp.ts WebMCP 自检
  public/       原样输出的静态文件：guofeng.js（设计稿动效运行时）· img/ ·
                .well-known/webmcp.md（给 AI 代理的说明书）
```

> 图里没画的 **App 相关部分**：`app/plugins/`（App 启动）、`app/components/app/`、`app/pages/app/`、`server/middleware/`（跨域密钥），以及根目录的 `capacitor.config.ts` 与 `android/`（Android 工程）。它们只在 Android App 的构建（`npm run build:app`）里起作用，网站构建不带这些页面；详见根目录 [README.md](README.md#app-形态capacitor) 的「App 形态」。

## 二、目录速查

| 位置 | 管什么 | 详细文档 |
|---|---|---|
| `app/pages/` | 10 个页面文件 = 全部路由（8 个网站的 + 2 个仅 App 的） | [app/pages/README.md](app/pages/README.md) |
| `app/components/` | 29 个组件（其中 1 个仅 App） | [app/components/README.md](app/components/README.md) |
| `app/composables/` | 15 个可组合函数（页面的逻辑都在这；其中 4 个仅 App） | [app/composables/README.md](app/composables/README.md) |
| `app/layouts/` | 2 个布局 | [app/layouts/README.md](app/layouts/README.md) |
| `app/assets/css/` | 4 个样式文件 | [app/assets/README.md](app/assets/README.md) |
| `app/middleware/`、`app/plugins/`、`app/utils/`、`app/app.vue` | 路由守卫、App 启动、文本处理 + App 的导航配置与本地存储、根组件 | [app/README.md](app/README.md) |
| `server/api/` | 42 个接口 | [server/api/README.md](server/api/README.md) |
| `server/routes/`、`server/middleware/`、`server/utils/` | 2 个 `.well-known` 路由、App 跨域密钥、11 个数据层文件 | [server/README.md](server/README.md)、[server/utils/README.md](server/utils/README.md) |
| `shared/` | 前后端共用的 WebMCP 工具定义、题库结构校验器（`validateBankPayload`）、题库格式示例（`samples/`，「查看示例格式」显示的就是它） | [shared/README.md](shared/README.md) |
| `scripts/` | 5 个脚本 + `brand/` | [scripts/README.md](scripts/README.md) |
| `data/` | 运行时数据与目录约定、题库 JSON 格式 | [data/README.md](data/README.md) |
| `public/` | 静态资源、`.well-known/webmcp.md` 说明书 | [public/README.md](public/README.md) |
| `android/` + 根目录 `capacitor.config.ts` | App 的 Android 工程与打包参数（出 APK 用） | [README.md](README.md#app-形态capacitor) |
| 根目录 | `nuxt.config.ts`（网站 / App 两种构建共用）、`package.json` 等 | [README.md](README.md) |

## 三、八条主要链路（从网址到文件）

看链路时记住一个原则：**页面只负责「取数据 + 摆组件」，逻辑在 composables，跨模块的串联在页面里完成**（比如「先查题库 → 再建答题会话 → 交给题卡显示」是 `quiz/[subject].vue` 串起来的）。

**① 学习页 `/hub?mode=quiz`**
`app/pages/hub.vue` → `useSubjects()`（`app/composables/useSubjects.ts`）→ `GET /api/subjects`（`server/api/subjects.get.ts`）→ `listSubjectsWithCounts()`（`server/utils/db.ts`，只查 `data/index.db`）→ 服务端直出 HTML → 浏览器水合。切 Tab 只改网址里的 `?mode=`，页面按「当前模式下有内容的科目」过滤卡片。

**② 做题 `/quiz/dianqi`**
`app/pages/quiz/[subject].vue` → `useBanks()`（`useBanks.ts`）→ `GET /api/banks?subject=dianqi&mode=quiz`（`server/api/banks/index.get.ts`，查索引得题库列表）→ 选中题库 → `GET /api/banks/{题库id}`（`server/api/banks/[id].get.ts`）→ `readBankJson()`（`server/utils/bank.ts`，读 `data/quiz/xxx.json`）→ `useQuizSession()`（`useQuizSession.ts`）按「本轮题数」与顺序 / 乱序生成本轮题目队列（乱序只抽没答过的题）、判分、记错题、每答一题存答题记录 → `app/components/quiz/QuestionCard.vue` 显示（文字经 `app/utils/text.ts` 的 `withMath()` 再由 KaTeX 渲染公式）。设置在 `QuizSidebar.vue`（PC）/ `QuizSettings.vue`（手机），答题卡是 `QuizAnswerSheet.vue` 弹窗（点题号 → 页面 `onJump` → `session.jumpTo`）。题目里的图片走 `GET /api/media/{题库id}/img/xxx.png`（`server/api/media/[id]/[...path].get.ts`）。

**③ 后台登录与守卫**（后台页是 CSR：`nuxt.config.ts` 的 routeRules 给 `/admin` 设了 `ssr:false`，整条链路都在客户端）
打开 `/admin` → `app/middleware/admin-auth.ts` → `useAdmin().load()`（`app/composables/useAdmin.ts`，用 `useRequestFetch()` 才会带上 cookie）→ `GET /api/admin/me`（`server/api/admin/me.get
未登录：接口回 204，中间件在客户端 `navigateTo` 到 `/admin/login`（服务端返回的是应用壳，靠响应头 `X-Robots-Tag` 不被收录）。
已登录：进 `app/pages/admin/index.vue`，按 `?tab=` 渲染 `app/components/admin/` 下的页签组件。
登录提交：`app/pages/admin/login.vue` → `POST /api/admin/login` → 签发 cookie `zj_admin` → 跳 `/admin`。

**④ 上传题库**
`app/components/admin/BankManager.vue` → `AdminBankEditor.vue` → `POST /api/banks`（`server/api/banks/index.post.ts`）→ `validateBankPayload()`（`shared/utils/bank-validate.ts`）→ `writeBankJson()`（`server/utils/bank.ts`，落到 `data/quiz/` 或 `data/recite/`）→ 写 `banks` 表 → `writeAudit('upload_bank')`。

**⑤ 本地题库（数据不进服务器）**
`app/components/hub/LocalBankCard.vue` → `app/components/LocalBankModal.vue`（选文件 / 粘贴 JSON）→ `POST /api/local-bank/validate`（只把文本发来校验，不落盘）→ `useLocalBank().importBank()`（`app/composables/useLocalBank.ts`，写入浏览器 localStorage）→ 进入 `/quiz/local` 或 `/recite/local`（虚拟路由，两个 `[subject].vue` 里对 `local` 有特判）。

**⑥ 知识点 `/knowledge/falv`**
`app/pages/knowledge/[subject].vue`（`useFetch`，服务端就取好数据）→ `GET /api/knowledge?subject=falv` → `listKnowledge()`（`server/utils/db.ts`）→ `app/components/knowledge/KnowledgeList.vue` → 点下载 `GET /api/knowledge/download/{id}`（流式返回 `data/knowledge/falv/xxx.pdf`）。

**⑦ AI 代理操作站点（WebMCP / AI 密钥）**
工具定义只有一份：`shared/utils/webmcp-tools.ts`（19 个：6 个公开只读、11 个管理、2 个仅超管）。
- **浏览器里的代理**：`app/composables/useWebMcp.ts` 用 `@vueuse/core` 的 `useWebMCP` 把工具注册到 `document.modelContext`——公开工具在 `app.vue`（全站每页），管理类工具也在这里注册，凭本浏览器记住的 AI 密钥（生成密钥后点「复制」即记下，不做验证）按创建者角色挂载，不再用登录会话；请求只带 `Authorization: Bearer`、不带 cookie。代理 `getTools()` 发现 → `executeTool()` 调用 → 工具的 `run` 用页面里的 cookie 调 `server/api/*` → `requireAuth()`（`server/utils/auth.ts`）→ `AuthError` 带 401 / 403。
- **没有浏览器的代理**：带后台「密钥」页签生成的密钥（`Authorization: Bearer sk-…`）直接调同一个接口 → `requireAuth()` 没有会话时走 `requireApiKey()`（`server/utils/auth.ts`）→ 以密钥创建者身份生效。现在生成的密钥都是读写的；库里以前生成的只读密钥仍只能 GET。
- **怎么知道有哪些工具**：`public/.well-known/webmcp.md`（给代理读的说明书）+ `server/routes/.well-known/webmcp.get.ts`（机器可读清单，由 `server/utils/webmcp-manifest.ts` 从 `shared/` 生成）。
- **改完怎么验**：`scripts/check-webmcp.ts`。

**⑧ App：导入题库到本机**（仅 App 构建，全程在客户端；入口只有题库管理页 `/app/banks`，学习页不放入口卡）
`app/pages/app/banks.vue`（题库管理页：先列科目，点进科目才看题库）→ `app/components/app/ImportBanksModal.vue`（选来源：从服务器 / 本地文件 / 粘贴 JSON → 选类型：答题 / 背诵 → 服务器来源先列科目，「整科下载」直接在本机建同名科目并下载该科当前类型下的所有题库，或点进科目勾选题库再选放到哪个科目；本地文件 / 粘贴 JSON 解析后用 `validateBankPayload()`（`shared/utils/bank-validate.ts`）在本机校验结构，不请求服务器 → 导入）→ `useAppLibrary()` 的 `importFromServer()`（服务器来源）或 `importLocal()`（本地文件 / 粘贴）（`app/composables/useAppLibrary.ts`）。服务器来源每套题库一次跨域请求 `appFetch(server, '/api/banks/{id}')`（`app/composables/useAppServers.ts`，带 `Authorization: Bearer <NUXT_APP_KEY>`）→ `server/middleware/app-key.ts` 校验密钥 → `server/api/banks/[id].get.ts` 读正文 → 题图逐张下载 → `app/utils/app-storage.ts` 写进 App 私有目录（`banks/<题库id>` 与 `banks/<题库id>-assets/`）→ 更新索引 `banks/index.json`；本地来源不联网，直接写文件与索引。之后做题不再联网：答题 / 背诵页走 `useBanks.ts` 的 `loadBankContent(id)` → `readBank(id)` 读本机文件。首页公告同理，是每台服务器各自的 `GET /api/notices` 合并出来的（`app/composables/useNotices.ts`）。

## 四、出 bug 了去哪找

先按现象找到行，再点进对应目录的 README。

### 样式与布局

| 现象 | 先看哪里 |
|---|---|
| PC 上某个元素样式不对 | 该元素的类名在 `app/assets/css/design.css` 里是哪条规则（类名都来自设计稿）→ 是不是被 `app/assets/css/app.css` 改了 → 两份设计稿本身是否就不一致 |
| 手机 / 窄屏样式不对 | `design.css` 末尾的 `@media (max-width:768px)` 块 → `app.css` 里的 768 媒体查询；JS 侧看 `app/composables/useBreakpoint.ts` |
| 样式改了 `design.css` 却被还原 | 它是生成物。要改生成规则改 `scripts/gen-design-css.mjs`，要临时覆盖写 `app.css` |
| 全站间距突然变大 / 变小 | `design.css` 头部注释或 `tokens.css` 的 `:root` 变量是否被注释吞掉（注释里不能出现「星号紧跟斜杠」） |
| 入场动效不播，或内容一直透明 | `app/composables/useGuofeng.ts`（加载时机；接口数据回来才渲染的列表、切页签时重建的区块，靠它里面的「DOM 新增兜底」补观察）→ `public/guofeng.js`（入场观察的选择器列表；注意 `observe(root)` 只找后代、不含 root 自身）→ `<html>` 有没有 `js` 类（`nuxt.config.ts` 内联脚本） |
| 印章不显示 / 字排错 | `useGuofeng.ts` 的 `buildSeals()`；元素要写成 `<span class="gf-seal-svg" data-seal="竹简">` |
| 明暗切换失效、刷新后不保持 | 按钮：`app/components/global/SiteHeader.vue`（`data-c-mode-toggle`）；存偏好：`public/guofeng.js` 的 `site()`；刷新恢复：`nuxt.config.ts` 的首帧内联脚本；`data-mode` 不能写进 `htmlAttrs` |
| 首页 PC 两屏滚动时被自动「翻」到某一屏 / 页头、侧栏、手机页头、后台页签栏想固定在屏幕边缘却跟着滚走了 | 全站的滚动吸附（`sticky` 与 `scroll-snap`）在 `app.css` 末尾「滚动吸附全部去掉」一节里统一关掉了（2026-12-28 用户要求）。要恢复某一处，删掉对应的覆盖即可；两屏本身的满屏高度仍来自 `design.css` 的 `.snap-*` |
| 首页手机端背景 / 排版不对 | `app/pages/index.vue`（`.home-mobile`）→ `app.css`「首页双形态」一节 |
| 页头在手机上显示错 | `SiteHeader.vue`（PC / 移动两套 DOM 同时渲染）→ `app.css`「页头双形态切换」 |
| 章节标题在手机上挤成竖排 | `app.css` 窄屏下的 `.gf-chapter` |
| PC 答题页左侧栏的间距 / 高度不对 | 侧栏粘在左侧（`.qz-side-quiz`，文件末尾「滚动吸附」一节）、**限高 80dvh**、超出才在内部滚动；间距在 `app.css`「答题页」一节开头的 `.qz-side-quiz`，各处用 `clamp(最紧, 随 dvh 变化, 最松)` 跟着窗口高度走（800 高约 603px、650 高约 486px，都不出滚动条）。左右内边距固定 12px 不能跟着放大，否则题型四个勾选会折行。短标题的分组靠 `.qz-ctrl-row`（标签列 58px）排成一行。`QuizSidebar.vue` 里不要写内联 `style`（内联样式没法从外部调） |
| 手机「练习设置」弹窗里多了一层卡片框 / 正文要滚动 | `QuizSettings.vue` 的根容器只挂 `.qz-side-sheet`（不要再挂 `.qz-side`，那会带来边框 / 底色 / 18px 内边距）；样式在 `app.css` 的 `.qz-side-sheet` 几条规则里（间距 10px、`.qz-ctrl-row` 标签列 64px）。「答题卡」按钮在底栏，与「确定」并排 |
| **弹窗叠弹窗：后开的被先开的盖住，或 Esc 关错了层** | `UiModal.vue`：每个弹窗打开时按先后拿递增的 z-index（模块级计数在组件顶部），Esc 只关 z-index 最大的那层。**不要用 DOM 顺序判断谁在上面**——Vue 的 Teleport 按各自锚点插内容，从另一个弹窗里再打开的弹窗不一定排在 body 最后 |
| 从底部浮层里再弹出来的层也想居中（不想底部浮层叠底部浮层） | 给那个 `UiModal` 传 `center`（手机端也走居中卡形态；答题卡 / 自定义题数 / 清除确认框都这么写） |
| 手机后台左右滑的是整页，不是页签栏 | `app.css`「后台补充」的 768 媒体查询：`.adm-shell` 必须是 `align-items: stretch`（设计稿给的是 `flex-start`，手机上外壳变成纵向后子元素不再被拉伸到满宽，页签条有多宽占多宽）→ 页签要排在内层滚动区 `.adm-tabs-scroll` 里（`AdminShell.vue`） |
| 手机后台找不到「退出」，或「退出」盖住了页签 | `AdminShell.vue` 移动分支末尾的 `.adm-tabs-logout`（必须在滚动区**外面**）→ `useAdmin().logout`；样式是 `.adm-tabs .adm-tabs-logout`（两级选择器，为了压过设计稿的 `.adm-tabs button`） |
| **一端改了另一端没跟着改**（PC 有手机没有，或反过来） | 先找分支点：搜 `isMobile`、`site-nav-`、`home-`，共六处（`AdminShell.vue`、`UiModal.vue`、`SiteHeader.vue`、`pages/index.vue`、`pages/quiz/[subject].vue`、`pages/recite/[subject].vue`）。成对的组件：`QuizSidebar` ↔ `QuizSettings`、后台左侧导航 ↔ 手机页签栏 |
| 手机弹窗的动画不对（走的是 PC 那个 16px 位移） | `app.css`「弹窗（UiModal）」一节末尾：过渡类加在 `.ui-modal-root` 自己身上，覆盖规则必须连写成 `.ui-modal-root.is-mobile.ui-modal-enter-from .ui-modal` |
| 弹窗里两个输入框贴在一起 | `app.css`「弹窗（UiModal）」：`.ui-modal-body > * + *` 给正文里相邻两块 14px。往弹窗里放字段直接放 `label.c-field`，不用自己包一层表单容器；如果自己加了容器，间距就得自己管 |
| 手机后台「知识点」列表每行只剩图标和一个撑满整行的「删除」，标题被挤没 | `app/components/admin/BankManager.vue` 的知识点行：「删除」按钮必须**直接放在 `.kn-row` 下**，不能套 `.adm-row-actions`（那条手机端规则 `flex: 1 1 100%` 是给可换行的 `.quiz-card` 用的，`.kn-row` 不换行，套了就把 `.kn-row-main` 挤成 0 宽） |
| 手机上某一页能左右拖，整页被撑宽 | 在控制台量哪一行 `scrollWidth` 超过屏宽。行内长文本没有可断行的空格（网址、哈希）→ 加 `overflow-wrap: anywhere`（知识点行的元信息 `.kn-row-meta` 在 `app.css`「知识点」一节，密钥明文 `.adm-hash` 用的是 `word-break: break-all`）；是页面级的页签栏 → 见上面「手机后台左右滑的是整页」 |
| 发布页某条版本的平台标签不对 / 没有「打开网页版」 | `app/pages/release.vue` 的 `platformLabel()`（看 `has_web` 和有没有安装包）；后台表单的发布类型在 `app/components/admin/ReleaseManager.vue`；「当前网页版本」取最新一条 `has_web = 1` |
| 手机 APP 检查更新失败、收不到热更新包，或提示的版本不对 | 接口 `server/api/release/app/latest.get.ts`（路径被已发布的 APP 硬编码，不能改名；`?code=` 是本机版本号，`apk` 取 APP 版本号最大的那条，`ota` 取「最低兼容版本号 ≤ 本机 < 包的版本号」的最新一条）→ 数据在 `releases` 表的 `app_version_code` / `ota_*` 列（后台发布表单填「APP 版本号」、传 .wgt；旧站记录靠 `npm run migrate` 从 `data/release/releases.json` 导入）→ 热更新包文件要在 `data/release/ota/` 下，下载走 `/api/releases/download/ota/…`（`releases/download/[...path].get.ts`，后缀必须与目录一致）。APP 端逻辑在旧仓库 `pages_APP/pages_APP/utils/otaUpdater.js` |
| 发布页是空的，可 `data/release/` 里明明有文件 | 新版不读文件、读 `releases` 表。旧站的 `releases.json` 与 apk / wgt 拷进 `data/release/` 后还要跑一次 `npm run migrate`（只拷 JSON 没拷安装包的记录会被跳过并在输出里报告） |
| 发布页左侧面板少了某一平台 / 三块顺序不对 / 版本不是最新 | `app/pages/release.vue` 的 `blocks`：依次取最新一条含网页版本的（「网页版」）、最新一条带 apk 的（「Android APK」）、最新一条带 exe 的（「Windows」）；哪一类一条都没有就不出那一块。同一条发布同时带网页版和安装包时，更新说明只写在先出现的那块。样式在 `app.css`「发布页：左侧面板」一节 |
| 首页不显示公告 / 公告内容、顺序不对 / 不滚动 | 公告存 `notices` 表：后台「公告」页签（`app/components/admin/NoticeManager.vue`）看是否启用、排序；首页跑马灯是 `app/components/home/HomeNotice.vue`（只显示启用中的，多条按排序用「✦」连成一条；**整个胶囊是按钮，点开弹窗列出全部公告**）；样式在 `app.css`「首页公告」一节（PC 宽 25dvw）；接口 `server/api/notices*` |
| 手机底部导航多了一项之后被挤到第二行 / 各项宽度不一 | 设计稿把 `.tabbar-in` 写死成 4 等分（`design.css` 的 `repeat(4,1fr)`）；`app.css`「布局骨架」一节末尾改成了按实际项数自动等分一行（2026-12-30 加「GitHub」后是 5 项）。导航项本身在 `app/utils/app-nav.ts` 的 `tabItems`，外部地址（以 http 开头）由 `TabBar.vue` 渲染成新开页的 `<a>` |
| 首页 hero 的第二个按钮要改 / GitHub 地址要换 | 网页是 `app/pages/index.vue` PC hero 的 `<a :href="repoUrl">`（原来是「进入后台」，2026-12-30 用户要求换成 GitHub；后台入口保留在「更多」、页头、页脚、底部导航）。地址只有一处：`app/utils/site-links.ts` 的 `REPO_URL` |
| 图标显示成太阳（设置按钮、底部导航「后台」） | 设计稿图标库里的 `i-gear` 原本画成了太阳，2026-12-28 已换成真正的齿轮：源在 `设计稿/003-PC/003-水墨竹简/index.html` 的图标 sprite（`设计稿/004-移动端` 与 `public/img/icons.svg` 同步改），`node scripts/gen-design-css.mjs` 重新生成 `app/components/global/IconSprite.vue` |
| 答题页「全局」模式下左侧栏跟着页面滚走了 | `.qz-side-quiz` 是粘性定位（`app.css` 末尾「滚动吸附全部去掉」一节里紧跟的那条）：`position: sticky; top: 16px`，并限高 `100dvh` 内部滚动。背诵 / 知识点页的侧栏仍随页面滚 |
| 浏览器里 AI 代理看不到 WebMCP 管理类工具 | 管理类工具一律凭本浏览器记住的 AI 密钥（不再看登录态）：让管理员在后台「密钥」页生成一把密钥并点「复制」（`KeyManager.vue` 弹窗，明文只显示这一次）。状态与清除在 `app/composables/useWebMcp.ts` 的 `useWebMcpKey()`（`localStorage` 的 `zhujian.webmcp.key`）；请求只带 `Authorization: Bearer`（`shared/utils/webmcp-tools.ts` 的 `apiFetch`）；密钥被删除后第一次调用会自动忘掉 |
| 审计日志里「某某的AI助手」是谁 | 管理员的 AI 助手凭 AI 密钥做的操作：`server/utils/audit.ts`（`via` 列 + `writeAudit()` 的第 5 个参数）→ 各接口里 `writeAudit(auth.id, …, auth.viaApiKey === true)` |

### SEO（标题 / 描述 / 收录 / 分享卡片）

先跑 `npm run check:seo`（站点要先启动），它会指出是哪一页的哪一项不对。

| 现象 | 先看哪里 |
|---|---|
| 某一页标题或描述不对、canonical 指错了地址 | 该页面 `<script setup>` 里的 `usePageSeo({ title, description, path, … })`；规则本身在 `app/composables/usePageSeo.ts`（全站只改这一个文件） |
| 页面标题里少了「· 竹简学习台」后缀，或首页标题重复了站点名 | `nuxt.config.ts` 的 `app.head.titleTemplate`；首页传了 `bareTitle: true` |
| canonical / 站点地图 / `og:image` 里的域名不对 | `nuxt.config.ts` 的 `site.url`（部署时可用环境变量 `NUXT_SITE_URL` 覆盖；预渲染的 `/hub` 要重新构建） |
| `/robots.txt` 404 或内容不对 | `server/routes/robots.txt.get.ts`（按请求动态生成，不放 `public/` 静态文件） |
| 站点地图少了科目页 / 多了后台页 | 科目页来自 `server/api/__sitemap__/urls.get.ts` → `server/utils/sitemap.ts`（没有内容的科目页不列）；排除规则在 `nuxt.config.ts` 的 `sitemap.exclude`；模块缓存 10 分钟，后台上传题库后等一会儿 |
| 后台页 / 本地题库页被搜索引擎收录了 | 后台页是 CSR，页面级 meta 要等客户端渲染才出现，稳定的闸门是 `nuxt.config.ts` routeRules 里的 `X-Robots-Tag`（本地题库页仍是 SSR，另有页面 meta）。`robots.txt` 里**故意不屏蔽** `/admin`——屏蔽了爬虫反而读不到 noindex |
| 图片没有缓存 / 换了图还是旧的 | 静态图片（`/img/**` 与根下的图标、分享图）的 7 天缓存头在 `nuxt.config.ts` 的 routeRules；题图 `/api/media/**` 的在 `server/api/media/[id]/[...path].get.ts`。文件名没有版本号所以不加 `immutable`——换了图最多 7 天后生效，急的话改文件名 |
| 答题 / 背诵页直出的 HTML 里没有标题、只有一句「还没有题库」 | `app/pages/quiz/[subject].vue` / `recite/[subject].vue` 的 `.qz-intro` 科目概况是否还在、`useBanks()` 是否仍是服务端取数（`useAsyncData`） |
| 旧地址 `/quiz` `/recite` `/knowledge` 变成 404 | `nuxt.config.ts` 的 `routeRules`（301 到对应的学习页） |
| 标签页上没有网站图标 / 分享链接没有大图 | `nuxt.config.ts` 的 `app.head.link`；图片文件在 `public/`（`favicon.*`、`og-image.jpg`，生成方式见 `public/README.md`） |
| 404 页是 Nuxt 自带的英文页 | `app/error.vue` 是否存在（它替换整个 `app.vue`） |

### 控制台报错

| 现象 | 先看哪里 |
|---|---|
| Hydration mismatch 警告 | 有没有脚本在水合完成前改了 DOM（guofeng.js 必须走 `useGuofeng.ts` 延后加载）；`useBreakpoint` 服务端一律按 PC 输出；`usePageSeo` 的 title 要写成函数 |
| `Failed to resolve component` | 组件按**文件名**自动导入（`nuxt.config.ts` 里 `pathPrefix: false`）：`components/hub/ModeTabs.vue` 的标签是 `<ModeTabs>`，不是 `<HubModeTabs>` |
| 标题显示成科目代码（如 `falv`） | `usePageSeo({ title: () => … })` 没写成函数 |
| 接口 401 / 403 | `server/utils/auth.ts` 的 `requireAuth` / `requireSuperAdmin`；cookie `zj_admin`；密钥文件 `data/.auth-secret`（删掉它 = 所有人被登出） |

### 数据不对

| 现象 | 先看哪里 |
|---|---|
| 学习页科目多了 / 少了 | `app/pages/hub.vue` 的 `visibleSubjects` 过滤 → `GET /api/subjects` → `server/utils/db.ts` 的 `listSubjectsWithCounts()` → `data/index.db` 的 `subjects` 表（科目在后台「题库管理 → 科目」里增删改，接口 `server/api/subjects/`） |
| 学习页的科目 / 计数是旧的（后台上传后没变） | `/hub` 是构建时预渲染的，直出的数据是构建那一刻的快照；`app/pages/hub.vue` 在水合结束后重取一次。必须用 `onNuxtReady`，用 `onMounted` 会被 Nuxt 的水合缓存直接打发、不发请求 |
| 题库列表少了 / 多了 | 文件在不在 `data/quiz/`、`data/recite/` → 文件名前缀能不能被科目的识别关键字认出来（关键字存在 `subjects` 表里，后台「科目」子页签可改；匹配规则 `server/utils/subjects.ts` 的 `matchSubjectByFileName`）→ 后台点「同步索引」（`server/api/banks/resync.post.ts` → `server/utils/sync.ts`） |
| 新建 / 改了科目后题库没归进去 | 同步索引不会自动跑：到后台点一次「同步索引」，题库才按新的关键字重新归类 |
| 删除科目后，它名下的题库 / 资料也没了 | 有意为之：删科目是**级联**的（用户要求）。确认框里写明了会连带删除的数量；接口 `server/api/subjects/delete/[code].delete.ts` 在一个事务里删 `banks` / `knowledge_items` / `subjects` 行，再删题库 JSON 与 PDF。不可恢复，只能从 git 仓库或备份里把文件拷回 `data/` 再点「同步索引」 |
| 题库列表里「上传：—」 | 只有经后台上传的题库才记上传人（`banks.uploaded_by`）；直接放文件再同步索引的没有这一项。列表接口 `server/api/banks/index.get.ts` 只对带登录身份的请求返回 `uploader_name` |
| 题目内容不对 | 题库 JSON 文件本身（唯一真源）；显示逻辑在 `QuestionCard.vue`，判分在 `useQuizSession.ts` |
| 公式不渲染 / 显示源码 | `app/utils/text.ts` 的 `withMath()` → `QuestionCard.vue` / `ReciteCard.vue` 里挂载后的 KaTeX 调用 → `app.css` 的 KaTeX 一节 |
| 题目图片不显示 | `server/api/media/[id]/[...path].get.ts`；图片要放在 `data/quiz/img/` 或 `data/recite/img/` 下 |
| 答题进度 / 错题本 / 答题记录丢了或不回填 | `app/composables/useQuizSession.ts`（答题记录每答一题写进 `progress[题号].answer`，进页面时回填；答题卡弹窗底栏的「清除答题记录」只删 `answer` / `correct`，不动错题标记）；存储键 `zhujian.serverProgress.quiz`（网站的服务器题库；App 也沿用这个键名，经本机存储层落盘）、`zhujian.localProgress.quiz`（网站导入的本地题库）、`zhujian.lastBank.quiz.{科目}` |
| 新题库第一次打开时点「加入错题」按钮文字不变、答题卡「已答」数不更新（已有答题记录的题库却正常） | `app/pages/quiz/[subject].vue` 的 `progressRef`：**computed 里只能读**，进度桶由 `ensureServerProgress()` 在切库 / 存档换新时建好。原来写成 `serverProgress.value[bankId.value] ??= {}`，等于在 computed 求值时改自己依赖的数据，Vue 3.5 的依赖链从第二次写入起就不再通知订阅者（2027-01-02 用户在 App 上报告，桌面版复测时抓到；只在题库第一次打开、需要建桶时触发，所以已有记录的题库复现不了） |
| 错题模式下点「移出错题」后那道题还留在列表里、按钮变回「加入错题」、计数不变 | `app/composables/useQuizSession.ts` 的 `toggleWrong`：错题模式下移出 / 加入后要立即重建本轮并停在原位置（2026-01-02 修复；之前的版本不重建，看起来像「移出了还在错题里」） |
| 本轮题数不对 / 乱序抽到答过的题 / 「全部」模式下答过的题不见了 / 答题卡点题号没跳过去 | 都在 `useQuizSession.ts` 的 `buildRound(startIdx?)` 与 `jumpTo()`：限了题数（20 / 50 / 100 / 自定义）时顺序从第一道没答的题往后取、乱序只抽没答的；选「全部」时整库都进本轮（顺序从第 1 题开始，乱序整库打乱，答过的照样回填显示）；`QuizCountPicker.vue` 只管把数字写进 `settings.count`；`QuizAnswerSheet.vue` 点题号先让设置生效再跳 |
| 本地题库串到另一个模式 / 丢失 | `app/composables/useLocalBank.ts`（注意 mode 参数要传 getter）；界面在 `LocalBankCard.vue`、`LocalBankModal.vue` |
| `/quiz/local`、`/recite/local` 打开是空白 | 对应 `[subject].vue` 里 `bankId` 的初始值必须是 `'local'` |
| 知识点在页面上看不到 | PDF 必须在 `data/knowledge/{科目}/` 下**并且** `knowledge_items` 表里有记录：跑 `scripts/migrate.ts`（会把根目录的 PDF 归位；已经放在科目目录下但没入索引的也会补进去）或在后台上传 |
| 文件下载失败 / 很慢 | `server/api/knowledge/download/[id].get.ts`、`server/api/releases/download/[...path].get.ts`；线上还要看 nginx 的缓冲配置 |
| 后台「同步索引」没效果 | `server/utils/sync.ts`；看返回的 `errors` 列表（科目识别不出、不是合法 JSON） |

### App（Android App）

先在电脑上用 `npm run preview:app` 复现（根 README「不装手机，先在电脑上验 App」）：能复现的问题不必每次都装手机；只有依赖原生壳的那几样（文件落盘、图片、状态栏 / 启动屏、系统浏览器、返回键）必须上真机。

| 现象 | 先看哪里 |
|---|---|
| App 打开只有纸张背景，没有内容 | 左下角有没有红色的错误面板 `#zj-diag`——有就是页面渲染出错，面板上写着原因。已知的一种：调了 `useSiteConfig()`（App 构建没有 sitemap 模块，这个函数不存在）；`usePageSeo` 已在 App 下提前返回，新写的代码不要再调它。没有面板、但内容一直不出现（透明）：`onNuxtReady` 没触发（WebView 里 `requestIdleCallback` 常常不来）。兜底是 `nuxt.config.ts` head 里的两段内联脚本（把 `requestIdleCallback` 换成 `setTimeout`、4 秒后强制入场），确认它们排在入口模块之前 |
| 「服务器」页测试连接失败 | 提示「连接失败」= 网络层：域名写错、断网，或服务器没带 CORS 头（**没部署这一版代码的服务器就会这样**）。提示「App 密钥无效」= 服务器回了 401：密钥不对，或服务器根本没配 `NUXT_APP_KEY`——看服务器日志有没有 `[app-key] … 没有配置`。规则在 `server/middleware/app-key.ts` |
| 导入题库失败 / 卡在某一套 | `app/composables/useAppLibrary.ts` 的 `importFromServer()`（服务器来源）：先跨域拉正文，再逐张下图，哪一步失败都写进结果弹窗的失败清单。「题图下载失败」多半是图片接口跨域被拦或超时。本地文件 / 粘贴 JSON 走 `importLocal()`，不联网；解析或结构校验的错误列在弹窗里对应那一项下面（校验器 `shared/utils/bank-validate.ts`）。电脑预览里报「存储空间不足」是 localStorage 的 5MB 限制，属正常，换手机 |
| 新建科目 / 导入报「写入本机文件失败：…」 | 提示后面带着插件给的原因和错误码（真机上看不了控制台，只能靠它）。`OS-PLUG-FILE-0011 Missing parent directory` = 写文件时父目录不存在：`app/utils/app-storage.ts` 的 `writeText` / `writeBinary` 必须带 `recursive: true`（插件默认 false，2026-12-30 真机踩过）。`OS-PLUG-FILE-0007 … user denied permission` 才是权限问题——`Directory.Data` 不需要权限，出现它说明有人把目录改成了公共目录。**不是权限问题就别去申请权限**。报错之后列表里不该出现没存上的东西：改索引都走 `commit()`，写失败会回滚；若没回滚，查是不是绕过 `commit()` 直接改了 `library.value` |
| 导入后学习页没有这个科目 | App 的学习页科目 = 本机科目列表（`useSubjects.ts` 的 App 分支读 `useAppLibrary` 的 `library.folders`），且只显示当前类型下有题库的科目；刚导入完就该出现，没有的话先看是不是切在另一个 Tab（答题 / 背诵），再看 `banks/index.json` 里这条题库的 `subjectId` 对不对得上科目 |
| 答题页提示「题库文件不存在」 | 界面的列表来自索引、正文来自 `banks/<题库id>` 文件：索引有、文件没有就会这样。`deleteBank` / `deleteSubject` 都是「先把索引写成功、再删文件」，正常不会留下这种半截状态，出现了一致性问题多半是文件被外部动过 |
| 公告是空的 / 少了某台服务器的 | `useNotices.ts` 的 App 分支：每台服务器各拉各的，连不上的那台这次就不出现；一台服务器都没添加时自然是空的 |
| 点 GitHub 外链没反应 / 在 App 里跳走了 | App 里外链必须带 `target="_blank"`（或 `rel="external"`），由 `app/plugins/app-init.client.ts` 拦截后交给系统浏览器。指向 GitHub 的入口：页脚、首页「更多」、底部导航的最后一项（App 里没有版本发布页，原发布入口也指向它）；地址只在 `app/utils/site-links.ts` 的 `REPO_URL` 定义一次，导航项在 `app/utils/app-nav.ts` |
| 题库里带图片的题不显示图 | 导入时题图写进了 `banks/<题库id>-assets/`，正文里的路径是 `Capacitor.convertFileSrc()` 换过的地址（`app/utils/app-storage.ts` 的 `writeBinary`）；第三方图床的完整 `http(s)://` 地址原样保留，要联网才看得到 |
| 网站里打开 `/app/banks` 被送回首页 | 本来就该这样：网站构建不带这两页（`nuxt.config.ts` 的 `pages:extend` 把 `/app/*` 从路由表里摘掉了，`routeRules` 再 302 回首页）。只有 `npm run build:app` 的产物里有这两个页面 |

### 桌面版（Windows exe，Tauri）

桌面版 = App 构建 + `src-tauri/` 的壳，页面逻辑与 App 完全相同，上面「App」一节的排查行大多照样适用。只有「依赖壳」的几处走自己的分支：

| 现象 | 先看哪里 |
|---|---|
| 新建科目 / 导入报「写入本机文件失败：…」 | `app/utils/app-storage.ts` 的 `createTauriStorage()`（写 `%APPDATA%\codes.ozif.quiz.desktop\`）；提示里带的原因若是 `forbidden path` / `not allowed` 之类，是权限作用域没放行：`src-tauri/capabilities/default.json` 要有 `fs:default` + `fs:allow-app-write-recursive`（只放行 App 数据目录，别图省事开 `fs:scope-app-recursive` 以外的东西） |
| 题库里带图片的题不显示图 | 桌面版的题图地址是 `convertFileSrc()` 生成的 `http://asset.localhost/…`（`app-storage.ts` 的 `writeBinary`）：`src-tauri/tauri.conf.json` 里 `app.security.assetProtocol.enable` 要为 true、scope 含 `$APPDATA` 与 `$APPDATA/**`；文件本身在 `%APPDATA%\codes.ozif.quiz.desktop\banks\<题库id>-assets\` |
| 点 GitHub 外链没反应 / 在窗口里跳走了 | `app/plugins/app-init.client.ts` 的 `desktop` 分支（`@tauri-apps/plugin-opener` 的 `openUrl`）；能开哪些地址由 `opener:default` 决定（http / https / mailto / tel）。外链同样必须带 `target="_blank"` 或 `rel="external"` |
| 编译报 `rustc x.y.z is not supported by the following package` | `src-tauri/rust-toolchain.toml` 钉的 Rust 版本低于依赖要求，改成要求的版本（rustup 会自动下载，不动全局默认的 stable） |
| `tauri build` 卡在下载 NSIS / WiX | Tauri 从 GitHub 下载打包工具到 `%LOCALAPPDATA%\tauri\`，网络不通就挂住；挂代理或换网再试，装过一次就不用再下 |
| 编译报找不到 MSVC / 链接器 `link.exe` | 需要 VS Build Tools 的「使用 C++ 的桌面开发」+ Windows SDK（本机在 `D:\AppFile\AppFile\VS\Microsoft Visual Studio\18\BuildTools`）；装好后重开终端再试 |

### 后台行为

| 现象 | 先看哪里 |
|---|---|
| 后台页是 CSR 还是 SSR | **CSR**：`nuxt.config.ts` 的 routeRules 给 `/admin`、`/admin/**` 设了 `ssr:false`（2026-12-28 用户要求「除了管理员后台其他的都上服务端渲染」，与旧站一致）；前台其余页面全部服务端渲染 |
| 不登录也能进后台 / 登录了还被踢回登录页 | 后台是 CSR，守卫在客户端跑：`app/middleware/admin-auth.ts`、`admin-guest.ts` → `app/composables/useAdmin.ts` → `server/api/admin/me.get.ts`（未登录回 **204**，前端拿到的是 `undefined` 不是 `null`）。服务端不再 302，页面壳是公开的、靠 `X-Robots-Tag` 不被收录 |
| 刷新后台页面丢失登录 | `useAdmin.ts` 里必须用 `useRequestFetch()`，全局 `$fetch` 在服务端不转发 cookie |
| 上传题库报错文案 | `shared/utils/bank-validate.ts`（逐条中文错误）→ `server/api/banks/index.post.ts` |
| 某个页签不显示 | `app/components/admin/AdminShell.vue`（发布、用户两个页签仅超管可见） |
| 审计里少了记录 | `server/utils/audit.ts` 的 `writeAudit()`；对应写接口有没有调用它 |
| 密钥页只看到自己创建的密钥，看不到别人的 | **本来就该这样**：`server/api/keys/index.get.ts` 按创建者过滤（普通管理员只拿自己的，超管拿全部）；超管列表的「所属」列在 `app/components/admin/KeyManager.vue` |
| 题库管理页标题下的 App 密钥不显示 / 点了没反应 | 那一块在 `app/components/admin/BankManager.vue`（`.adm-appkey`）：数据来自 `GET /api/app-key`（`server/api/app-key.get.ts`，只认登录会话、不接受 AI 密钥；服务器没配 `NUXT_APP_KEY` 时显示「还没有配置」；接口取不到就整块不显示）。点击复制走 `navigator.clipboard`，失败会提示手动选中。样式在 `app.css`「后台补充」的 `.adm-appkey-value`（与答题页公式 `.qz-math` 同一组底色 / 圆角 / 等宽字体） |
| 「查看示例格式」里的示例要改 | `shared/samples/` 的两份 JSON（答题版 `bank-quiz.json`、背诵版 `bank-recite.json`），App 导入弹窗与网页本地题库弹窗都从这里读，按「题库类型」切换。改完要能通过 `shared/utils/bank-validate.ts`；**不要用 Vite 的 `?raw` 导入**（Nitro 服务端打包不认，网站构建会报错），普通 `import` 后 `JSON.stringify(…, null, 2)` |
| 删除密钥返回 403 | 动的不是自己创建的密钥（超管不受限），归属校验在 `server/api/keys/delete/[id].delete.ts` |
| 删除管理员报错 / 删不掉 | 删除是软删除：`server/api/admins/[id].delete.ts`。若改回硬删除，登录过的管理员会因审计记录的外键被数据库拒绝（500） |
| 删除过的管理员还能登录 / 还在列表里 | `server/utils/auth.ts`：登录用 `getAdminByName()`、每次请求用 `requireAuth()`，都只认 `status = 'active'`；列表 `listAdmins()` 排除 `deleted` |
| 删除过的管理员，他的密钥还能用 | 删除接口在同一个事务里把名下密钥全部删掉（密钥没有吊销态，不要了就删行），检查 `server/api/admins/[id].delete.ts` 里那条 `DELETE FROM ai_keys` |
| **AI 代理看不到工具 / 工具少了** | 先对照挂载规则（公开全站；管理类凭本浏览器记住的 AI 密钥，超管工具还要求密钥创建者是超管，见 `app/composables/useWebMcp.ts` 头注释）：`getTools()` 返回空多半是浏览器不支持 WebMCP（`typeof document.modelContext`）；只有公开工具 = 本浏览器没记住密钥或密钥已被删除；工具内容不对看 `shared/utils/webmcp-tools.ts` |
| 工具调了报 `UNAUTHORIZED` / `FORBIDDEN` | 工具本身不做权限判断，看后端：`server/utils/auth.ts` 的 `requireAuth()` / `requireSuperAdmin()`；返回的 `AuthError.statusCode` 是 401 还是 403 |
| 带 AI 密钥调接口 401 / 403 | `server/utils/auth.ts` 的 `requireApiKey()`：401 = 密钥无效 / 已删除 / 创建者已停用；403 = 以前生成的旧只读密钥发了写请求（历史兼容，现在生成的都是读写）。密钥在后台「密钥」页签生成，只存 sha256 |
| 改了工具定义，说明书 / 清单没变 | 清单是实时生成的会自动变；`public/.well-known/webmcp.md` 要手动同步。跑 `npm run check:webmcp`（`scripts/check-webmcp.ts`）会指出哪里不一致 |
| `/.well-known/webmcp` 打不开 | `server/routes/.well-known/webmcp.get.ts`；内容来自 `server/utils/webmcp-manifest.ts`。说明书是静态文件 `public/.well-known/webmcp.md` |
| 老库升级后接口报「no such column」 | 给老表加了列但没写补列迁移：`server/utils/db.ts` 的 `COLUMN_MIGRATIONS`（`CREATE TABLE IF NOT EXISTS` 对已建好的表不起作用） |

## 五、全局约定（容易踩的坑，改代码前过一遍）

1. **样式四层，加载顺序固定**（`nuxt.config.ts` 的 `css`）：`tokens.css`（变量）→ `guofeng.css`（国风通用层）→ `design.css`（生成物，勿手改）→ `app.css`（手写补充，日常改样式基本都改这里）。
2. **断点只有一个：768px**。CSS 的 `@media (max-width:768px)` 与 JS 的 `useBreakpoint().isMobile` 必须一致，否则中间那段宽度会出现「已是手机布局、却渲染着 PC 侧栏」。
3. **组件按文件名自动导入**，文件名必须全局唯一，标签名 = 文件名。
4. **动效脚本必须在水合之后跑**：`guofeng.js` 由 `useGuofeng.ts` 在页面就绪后动态加载；首帧必须同步完成的两件事（给 `<html>` 打 `js` 类、设 `data-mode`）写在 `nuxt.config.ts` 的内联脚本里。
5. **服务端渲染阶段发内部请求要带 cookie，只能用 `useRequestFetch()`**。
6. **错误不 throw，返回 `Error` 实例**：`server/utils/*` 失败时返回 `Error`，`server/api/*` 用 `instanceof Error` 判断后转成 `createError({ statusCode })`；题库校验返回 `{ ok, errors[] }`。
7. **文件是唯一真源，SQLite 只是索引**：列表接口只查库；正文只在 `GET /api/banks/{id}` 读一次文件。绕过后台直接往 `data/` 放文件后，要同步索引（题库）或跑建库脚本（知识点）。
8. **科目入库，题库文件名前缀决定归属**：科目存在 `subjects` 表里，在后台「题库管理 → 科目」增删改（`server/api/subjects/`，数据层在 `server/utils/db.ts`）；种子只在表为空时灌一次（`server/utils/subjects.ts` 的 `SUBJECT_SEEDS`）。题库文件名以某科目的「科目名称」或它的识别关键字开头就归这个科目（`matchSubjectByFileName(fileName, db)`）；改了关键字要再点一次「同步索引」。科目码创建后不可改；**删除科目是级联的**（连同题库、知识点与它们的文件一起删，`deleteSubjectCascade()`）。
9. **页面 SEO 一律走 `usePageSeo`**，title / description 用函数式写法 `() => …`（科目名是异步取回的）。它一次配齐标题、描述、canonical、分享卡片、robots、结构化数据；域名不在页面里写，取 `nuxt.config.ts` 的 `site.url`。后台、本地题库页、错误页传 `noindex: true`。改完跑 `npm run check:seo`。
10. **本地超管 `admin / admin123` 只用于开发**，上线前必须改。
11. **PC 与手机是同一套功能的两副形态，改一端必须同步另一端**（用户明确要求）。去掉一个按钮、改文案、加入口之前先看另一端的对应物（`QuizSidebar` ↔ `QuizSettings`、后台左侧导航 ↔ 手机页签栏、页头 / 首页的两套 DOM）。
12. **WebMCP 的工具定义只有一份**：`shared/utils/webmcp-tools.ts`。改它 → 清单自动跟着变，说明书 `public/.well-known/webmcp.md` 手动同步 → 跑 `npm run check:webmcp`。
13. **给老表加列要写两处**：`server/utils/db.ts` 的 `DDL`（新库）+ `COLUMN_MIGRATIONS`（已有库启动时补列）。
14. **身份校验失败用 `AuthError`**：接口里统一 `auth instanceof AuthError` → `createError({ statusCode: auth.statusCode, statusMessage })`，不自己判 401 / 403。
15. **同一套代码两种构建（网站 / Android App），用 `__APP_BUILD__` 区分**：模板里不能直接写它（先 `const isApp = __APP_BUILD__`）；挂在两种构建都有的页面（如学习页）上的 App 专属组件用 `defineAsyncComponent` 挂，**条件里要直接写 `__APP_BUILD__`**（写成 `isApp ? …` 的话动态 `import` 消不掉，网站产物里会留下惰性 chunk；`pages/app/*` 只在 App 构建里有，里面直接 import 即可，现在唯一的 App 专属组件 `ImportBanksModal` 就是这样用的）；App 专属的共享状态用模块级 `ref`，不用 `useState`；App 构建里没有 `useSiteConfig()`。改取数逻辑时问一句「App 那条分支要不要跟着改」。

## 六、常用命令

```bash
npm install                                      # 安装依赖
npm run dev                                      # 开发服务器（默认 http://localhost:3000）
npm run migrate                                  # 建库：建表 + 种子科目（只在科目表为空时灌）+ 扫 data/ 灌索引（+ data/release/releases.json 存在时导入旧站发布记录）
npm run migrate -- --from <旧站data目录> --knowledge-subject falv   # 从旧站导入
npm run build && node .output/server/index.mjs   # 生产构建并启动
node scripts/gen-design-css.mjs                  # 设计稿改了之后重新生成 design.css 与图标组件
npm run check:webmcp                             # WebMCP 自检（站点要先启动）：工具定义 / 说明书 / 挂载卸载 / 接口绑定 / 密钥鉴权
npm run check:seo                                # SEO 自检（站点要先启动，只读）：robots / 站点地图 / 逐页标题描述 canonical OG 结构化数据 / 不收录页面 / 旧地址 301 / 图标与分享图
npm run build:app                                # App 构建（纯 SPA）→ .output/public/；接着 npm run cap:sync 同步进 android/ 才能出 APK
npm run preview:app                              # 在电脑浏览器里预览 App 构建（默认 3222；接口走真实跨域，要另起一个网站服务）
```

局域网验收 / 生产启动的细节见根目录 [README.md](README.md#本地启动与局域网访问)。
