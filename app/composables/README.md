# app/composables/ — 可组合函数（页面的逻辑层）

> 页面里「怎么取数、怎么判分、怎么存」的逻辑都在这里，页面只是把它们和组件串起来。Nuxt 自动导入本目录的导出，页面里直接写函数名（类型要 `import type`）。上层文档见 [`../README.md`](../README.md)。

## 一览

| 文件 | 一句话 | 谁在用 |
|---|---|---|
| `useBreakpoint.ts` | 全局断点 `isMobile`（≤768px） | 答题页、背诵页、后台壳……所有要做双形态的地方 |
| `useSubjects.ts` | 科目列表（含各模式题库数 / 题目数） | `hub` / `quiz` / `recite` / `knowledge` 四个页面 |
| `useBanks.ts` | 题库列表（服务端就取好）+ 读正文；导出题库的类型 | `quiz` / `recite` |
| `useQuizSession.ts` | 答题会话：题目队列 / 本轮题数 / 答题记录回填 / 答题卡跳题 / 判分 / 错题本 / 提交统计 | `quiz` |
| `useReciteSession.ts` | 背诵会话：句切 / 遮挡三模式 / 翻页 | `recite` |
| `useLocalBank.ts` | 本地题库：存在浏览器 localStorage，永不入库 | `hub` / `quiz` / `recite` |
| `useAdmin.ts` | 后台登录态与角色 | 两个路由中间件、登录页、后台壳与页签 |
| `useToast.ts` | 轻提示 | 各页面 |
| `useGuofeng.ts` | 设计稿动效的 Nuxt 适配 | `app.vue` |
| `useWebMcp.ts` | 把 WebMCP 工具注册到 `document.modelContext`（公开工具全站挂；管理类工具凭本浏览器记住的 AI 密钥挂），并管理那把密钥 | `app.vue`、`components/admin/KeyManager.vue` |
| `usePageSeo.ts` | 页面 SEO 一次配齐：标题 / 描述 / canonical / 分享卡片 / robots / 结构化数据 | 除后台外全部页面、两个后台页、错误页 |

---

## `useBreakpoint.ts` — 断点

`useBreakpoint()` → `{ isMobile, isReady }`。

- 断点 **768px**，必须与 CSS 一致（`design.css` 末尾的移动端覆盖块、`app.css` 的双形态切换都是 `@media (max-width:768px)`）。两边不一致时，中间那段宽度会出现「CSS 已是手机布局、JS 却还渲染着 PC 侧栏」。
- **服务端渲染时一律按 PC 输出**（`isMobile = false`），客户端挂载后再按真实宽度修正——否则水合不匹配。代价是手机首帧会先输出 PC 形态再被替换，所以 PC 专属侧栏在 `app.css` 里又用 CSS 先隐藏了一层兜底。

## `useSubjects.ts` — 科目列表

`useSubjects()` → `{ subjects, pending, error, refresh }`，数据来自 `GET /api/subjects`。共享状态，多个页面同时用只请求一次。科目名是异步来的，页面标题要写成函数式：`usePageSeo({ title: () => … })`。

## `useBanks.ts` — 题库列表与正文

`useBanks(subject: Ref<string>, mode: Ref<'quiz' | 'recite'>)` → `{ banks, pending, openBank }`

- `banks`：`GET /api/banks?subject=&mode=` 的结果（只查索引，不含题目），**在服务端就取好**（内部用 `useAsyncData`，渲染前会等接口回来）。所以直出的 HTML 里题库下拉已经列全了题库名、页面能显示「科目概况」，水合后也不用再请求一次。它是只读的计算值，页面只用 `watch(banks, …)` 和模板。
- `openBank(id)`：`GET /api/banks/{id}` 读一次正文，失败返回 `Error`。
- `subject` 为 `'local'` 时不发请求，`banks` 直接为空数组（本地题库虚拟路由）。

同时导出两个类型：`BankQuestion`（单题）、`BankContent`（整份题库）。**题库 JSON 的字段定义就在这个文件里**，前端所有用到题库结构的地方都引用它。

## `useQuizSession.ts` — 答题会话

```ts
useQuizSession(
  questions: Ref<BankQuestion[]>,                        // 当前题库的全部题
  progress: Ref<Record<string, QuestionProgress>>,       // 进度（题号 → 作答/对错/错题标记），由页面决定存哪
  saveProgress: () => void,                              // 进度变化后怎么持久化，由页面传入
)
```

返回：`draft` / `applied`（设置的草稿与已生效值）、`applySettings`（草稿 → 生效并重建队列）、`buildRound`、`round`（本轮题目队列）、`current`（当前下标）、`answers`（题号 → 作答）、`revealed`、`setAnswer`、`toggleReveal`、`toggleWrong`、`clearWrong`、`wrongSet` / `wrongCount`、`submit`、`jumpTo`（停到题库里某一题）、`clearAnswers`（清除答题记录）、`sheet`（答题卡数据）、`answeredCount`。（旧站有的「重新洗牌」`reshuffle()` 按用户要求去掉了，PC 与手机两端一致；要换一套顺序，把顺序切到「乱序」再点「确定」。）

要点：

- **设置改的是草稿**，点「确定」触发 `applySettings()` 才生效（对齐旧站）。
- 三种模式：`practice` 练习 / `wrong` 错题 / `recite` 背题；两种显示：`single` 逐题 / `all` 全局。
- 判分规则在 `judge(q, userAnswer)`：返回 `true` / `false`，未作答返回 `null`。多选要求完全一致；填空按每个空比对。
- **「显示答案」时如果答错，自动加入错题本**；背题模式下答案始终展示（`toggleReveal` 返回 `'recite'` 提示页面弹 toast）。逐题卡和全局模式的紧凑卡都有这两颗按钮（2026-12-30 用户要求补上紧凑卡的）。
- **手动加入 / 移出错题本**：`toggleWrong(idx)`，按钮文字由页面读 `session.wrongSet` 决定。**错题模式下移出后立即重建本轮、尽量停在原位置**（2026-01-02 修：之前不重建，被移出的题还留在列表里、按钮变回「加入错题」、计数也不变，看起来像「移出了还在错题里」——用户在 App 上报告的错题按钮问题，复测时抓到的）。
- 进度怎么存由页面决定（服务端题库存 `zhujian.serverProgress.quiz`，本地题库交给 `useLocalBank`，App 存本机），本函数只管调 `saveProgress()`。
- **答题记录（2026-12-30）**：每答一题就把作答写进 `progress[题号].answer`（选择 / 填空 / 简答都记），下次进入或刷新自动回填；清空输入框则删掉这条记录。`progress[题号].correct` 记揭示答案时判的对错。`clearAnswers()` 只删 `answer` / `correct`，错题标记 `wrong` 保留。
- **本轮题数（2026-12-30，只在练习模式生效）**：`settings.count` 是 `'all'` 或一个正整数（20 / 50 / 100 / 自定义）。
  - **「全部」**：整个题库都进本轮，答过的题照样显示（回填答案），不被藏起来——顺序时从第 1 题开始，乱序时整库打乱（2026-12-31 用户要求）。
  - 顺序 + 题数 N：从「第一道没答的题」开始往后取 N 道（都答过了就从第 1 题开始；不够 N 道就取到末尾）。
  - 乱序 + 题数 N：**只从还没答的题里抽** N 道；剩下的不够 N 道就把剩下的全部拉出来，不强凑数。所以乱序做完全部题后本轮会是空的，页面提示「都答过了」。
  - 错题 / 背题模式永远是全部题，设置组件里不显示这一项。
- **答题卡**：`sheet` 是按题库原顺序排的 `SheetItem[]`（`{ originalIndex, number, answered, pos }`），`pos` 是这道题在本轮里的位置、不在本轮为 `-1`。`jumpTo(originalIndex)`：在本轮里就直接停过去，不在就按当前设置重建一轮再停过去（顺序模式下以它为起点）。答题卡点题号 = 先让设置生效再 `jumpTo`，见 `QuizAnswerSheet.vue`。

## `useReciteSession.ts` — 背诵会话

`useReciteSession(questions: Ref<BankQuestion[]>)` → `{ mode, altStartOdd, current, peeked, total, question, paras, setMode, remask, isPeeked, togglePeek, nav }`

- 句切规则 `splitSentences(段落)`（对齐旧站）：逐字累加，遇 `。？！；：…` 即切，逗号顿号不切；段落按换行分。
- 遮挡三模式 `MaskMode`：`show` 全部不遮 / `alt` 隔句遮 / `mask` 全部遮；`MODE_LABEL` 是对应的中文名。
- 「重新遮挡」`remask()` 翻转奇偶（`altStartOdd` 跨题延续）；被遮句点击 `togglePeek` 固定显现。

## `useLocalBank.ts` — 本地题库

`useLocalBank(mode: MaybeRefOrGetter<LocalMode>)` → `{ bank, progress, importBank, clear, saveProgress }`

**全程 0 题库数据网络请求**：只有导入时把文本发到 `POST /api/local-bank/validate` 做一次结构校验（不落盘）。

浏览器里的四个键：

| 键 | 内容 |
|---|---|
| `zhujian.localBank.quiz` / `.recite` | 题库本体（答题、背诵各一份） |
| `zhujian.localProgress.quiz` / `.recite` | 作答进度 |

**两个坑（都踩过）**：

1. **`mode` 必须传 getter**，如 `useLocalBank(() => props.mode)`。学习页切 Tab 只改网址参数、组件不重建，传值的话 mode 会停在 setup 时的那个，把背诵题库写进答题的槽。`importBank` 内部也因此是在**校验返回之后**再取一次当前 mode。
2. **覆盖导入会清掉该模式的进度**（进度按题号存，换一套题后会错位），与覆盖确认框的文案一致。

## `useAdmin.ts` — 后台登录态

`useAdmin()` → `{ me, loaded, isSuper, isLoggedIn, load, logout }`

- `load()`：`GET /api/admin/me`，结果放进共享状态 `me`。**必须用 `useRequestFetch()`**——服务端渲染时只有它会把当前请求的 cookie 带上；全局 `$fetch` 不转发，已登录的人刷新 `/admin` 会被守卫误判成未登录。
- **未登录时接口回 204**，`$fetch` 解析出来是 `undefined` 而不是 `null`。所以这里写了 `?? null`，`isLoggedIn` 用 `!= null`。曾因为用 `!== null` 把未登录判成已登录，后台不登录就能进。
- `logout()`：清 cookie、清内存登录态、跳登录页。
- 守卫逻辑不在这里，在 [`../middleware/`](../README.md#middleware--路由守卫)。

## `useToast.ts` — 轻提示

`useToast()` → `{ push(text, kind?) }`，`kind` 为 `'ok'` / `'err'`，省略为普通提示；3 秒自动消失。渲染在 `components/global/UiToast.vue`（挂在 `app.vue`，所有布局可用）。

## `useGuofeng.ts` — 设计稿动效适配

设计稿是静态单页，动效脚本在页面加载时跑一次；Nuxt 是客户端路由，切换页面不会重新加载，所以要有人负责「每次路由变化后重跑」——就是这个文件。

`useGuofeng()` 做两件事：页面就绪后（`onNuxtReady`）跑一次；监听 `route.fullPath`，变化后在下一拍重跑。每次「跑」的顺序：

1. `loadGuofeng()`：**动态创建 `<script src="/guofeng.js">` 加载设计稿运行时**，全局只加载一次（Promise 单例）。
2. `buildSeals(document)`：给页面上所有 `.gf-seal-svg[data-seal]` 生成朱印 SVG（右起竖排，1~2 字一列、3 字以上两列）。
3. 题款：`.hero-poem` 逐字切分（`splitHeroPoem`）+ 首屏落章时序（`playHeroAnim`，印章取题款旁边的 `.gf-seal-svg`）。
4. `window.Guofeng.applyTexture()` + `observe(document)`：纸纹理 + 入场动效观察。

**兜底「之后才出现」的元素**（`watchLateReveals()`）：上面第 3 步的路由切换观察是固定延时一次性的，抓不到晚于它挂载的 DOM——接口数据回来才渲染的学习页科目卡、切换页签时重新创建的本地题库卡 / 后台题库列表都属此类，漏掉的元素会一直停在入场的隐藏态（透明）。所以水合结束后会用 `MutationObserver` 盯着 DOM 新增节点，发现有带入场类的，就延后一拍对**整个文档**再补一次 `Guofeng.observe`。两个要点：

- 必须对 `document` 补观察，不能只观察新节点：`guofeng.js` 的 `observe(root)` 只查找 root 的**后代**，不含 root 自身，而这些区块恰恰是容器自己带入场类。
- 重复观察是安全的：`guofeng.js` 的拆字 / 印章处理有幂等保护，已入场的元素会被跳过。

**为什么不在 `nuxt.config.ts` 里直接 `<script src="/guofeng.js">`**：它会直接改 DOM，早于 Vue 水合执行就会产生 hydration mismatch。首帧必须同步做的两件事（`<html>` 打 `js` 类、设 `data-mode`）单独写在 `nuxt.config.ts` 的内联脚本里，与本文件无关。

## `useWebMcp.ts` — WebMCP 工具注册

[WebMCP](https://developer.chrome.com/docs/ai/webmcp) 让浏览器里的 AI 代理能发现并调用页面提供的工具（`document.modelContext`）。本站把能力整理成 19 个工具，定义在项目根目录 [`shared/utils/webmcp-tools.ts`](../../shared/README.md)（前端注册、服务端出清单、说明书三处共用的单一真源）；本文件只负责「把哪些工具挂到哪个页面」。

两个函数（挂载基于 `@vueuse/core` 的 `useWebMCP`，与旧站同一机制）。**鉴权自 2026-12-28 起一律用 AI 密钥，不再用登录会话**（用户要求）：

| 函数 | 在哪调 | 挂什么 |
|---|---|---|
| `useWebMcpTools()` | `app.vue` 的 setup | 6 个公开只读工具（`auth = 'public'`）全站每页都有；13 个管理类工具看本浏览器记住了谁的密钥（`useWebMcpKey().state.role`），其中 2 个仅密钥创建者是超管才挂 |
| `useWebMcpKey()` | `app.vue`（`load()`）、`KeyManager.vue`（`remember()` / `clear()`） | 本浏览器记住的 WebMCP 密钥（`localStorage` 的 `zhujian.webmcp.key`）：生成密钥后点「复制」即记下，不做验证；工具调用拿到未授权时自动忘掉 |

**挂载 / 卸载的规则**（对应官方文档的建议：不要为「当前页面、当前身份下用户做不了的操作」注册工具）：

- 根组件在单页应用里只创建一次，所以公开工具整站只注册一次；关掉页面文档销毁，工具随之消失。
- 管理类工具也全站都挂，凭本浏览器记住的 AI 密钥：清除密钥 → `enabled` 变 false → 立即全部注销；密钥被服务器拒绝（已删除、创建者停用）→ 工具调用返回 UNAUTHORIZED 的同时忘掉密钥 → 同样全部注销。请求只带 `Authorization: Bearer`，`credentials: omit` 不带 cookie。
- 卸载不手写：每个工具各调一次 `useWebMCP`，它随所在组件的作用域销毁自动注销。

**两个注意点**：

- **必须在 setup 顶层同步调用**。`useWebMCP` 靠「当前作用域」登记清理函数，放进 `onMounted` 里会拿不到作用域，卸载时就不注销了。
- 不支持 WebMCP 的浏览器（`document.modelContext` 不存在）与服务端渲染阶段，`useWebMCP` 都自动空转，不需要额外判断。

**怎么验证**：`npm run check:webmcp`（见 [scripts/README.md](../../scripts/README.md)）会用一个假的 `document.modelContext` 跑这两个函数，核对 9 种登录 / 角色 / 销毁状态下的工具集合；它还会真调每个工具、核对说明书与清单。

相关：AI 代理没有浏览器时，可以带 AI 密钥直接调接口，见 [server/api/README.md](../../server/api/README.md) 的「AI 密钥」；给代理读的说明书在 `public/.well-known/webmcp.md`。

## `usePageSeo.ts` — 页面 SEO

对标旧站的 `usePageSeo`。页面在 setup 顶层调一次，就配齐了 `<title>`、描述、规范链接（canonical）、分享卡片（Open Graph / Twitter Card）、robots 和结构化数据（JSON-LD）。**全站 SEO 的规则只改这一个文件**；各页面只负责给出内容。

```ts
usePageSeo({
  title: () => `答题 · ${subjectName.value}`,      // 不含站点名，后缀由 titleTemplate 补
  description: () => `…`,                            // 20～160 个字，写清这一页有什么
  path: '/hub',                                      // 规范链接的站内路径；不传 = 当前地址
  noindex: isLocal,                                  // 后台 / 本地题库 / 错误页
  breadcrumbs: () => [{ name: '首页', path: '/' }, { name: '学习', path: '/hub?mode=quiz' }, { name: subjectName.value }],
})
```

- 所有字段都可以传固定值、`ref` 或函数；科目名、题库数这类异步数据用函数写，数据回来后标签自动更新。
- **域名不写在页面里**：站点地址与站点名取自 `nuxt.config.ts` 的 `site`（部署时可用环境变量 `NUXT_SITE_URL` / `NUXT_SITE_NAME` 覆盖，见根 README「部署」）。分享卡片图固定是站点根下的 `/og-image.jpg`。
- 结构化数据每页一段 `@graph`：`WebSite`（整站）+ `WebPage`（当前页）+ `BreadcrumbList`（传了 `breadcrumbs` 才有），与页面上显示的面包屑保持一致；页面还可以用 `schema` 追加别的类型。
- 同一内容有多个地址时（学习页的三个模式 `?mode=…`），用 `path` 把规范链接统一到其中一个，避免被当成重复内容。
- 首页标题里已经带站点名，传 `bareTitle: true` 不再补后缀；分享卡片标题可用 `ogTitle` 单独指定。

不收录的页面除了这里的 `noindex`，响应头里还有一道 `X-Robots-Tag`（`nuxt.config.ts` 的 `routeRules` 与 `server/plugins/robots-error.ts`），也不在站点地图里（`sitemap.exclude`）。**验证**：`npm run check:seo`（见 [scripts/README.md](../../scripts/README.md)）会抓每个页面的服务端渲染 HTML 核对以上全部内容。
