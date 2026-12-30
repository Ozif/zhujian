# app/pages/ — 页面与路由

> **文件路径就是网址**（Nuxt 文件路由）。PC 与手机共用这一套页面，两端形态上的差异在组件和 CSS 里解决。上层文档见 [`../README.md`](../README.md)，全局定位见根目录 [`MAP.md`](../../MAP.md)。
>
> **同一份路由，两种构建**：网站构建（`npm run build`）全部可用；App 构建（`npm run build:app`，见根 README「App 形态」）少了知识点、后台和「单份浏览器本地题库」这几页，多了 `/app/banks`、`/app/servers` 两页。两边互斥的路由各自跳走，见下面「路由规则」。

## 路由一览

| 网址 | 文件 | 布局 | 守卫 | 一句话 |
|---|---|---|---|---|
| `/` | `index.vue` | default | — | 首页：水墨首屏 + 三个入口 |
| `/hub?mode=quiz` / `recite` / `knowledge` | `hub.vue` | default | — | 学习页：先选功能，再选科目 |
| `/quiz/:subject` | `quiz/[subject].vue` | default | — | 答题页（`/quiz/local` = 本地题库） |
| `/recite/:subject` | `recite/[subject].vue` | default | — | 背诵页（`/recite/local` = 本地题库） |
| `/knowledge/:subject` | `knowledge/[subject].vue` | default | — | 知识点页 |
| `/release` | `release.vue` | default | — | 版本发布页（公开） |
| `/app/banks` | `app/banks.vue` | default | — | 题库管理（**仅 App**）：本机的科目与题库（先列科目，点进科目才看题库） |
| `/app/servers` | `app/servers.vue` | default | — | 服务器管理（**仅 App**）：添加多台服务器 |
| `/admin` | `admin/index.vue` | admin | `admin-auth` | 管理后台 |
| `/admin/login` | `admin/login.vue` | default | `admin-guest` | 后台登录页 |

`:subject` 是科目 code（`dianqi` / `falv` / `xiandai`，定义在 `server/utils/subjects.ts`）或虚拟值 `local`（本地题库，数据在浏览器里）。

两条不是页面文件的路由规则（都在 `nuxt.config.ts`）：**旧站的 `/quiz`、`/recite`、`/knowledge` 用 301 转到对应的学习页**（旧地址在搜索引擎里还有存量）；找不到路由时由 `app/error.vue` 渲染中文错误页（带 noindex）。

**App 构建自己的跳转规则**（同一份 `routeRules`，只在 `BUILD_TARGET=app` 时生效）：`/knowledge` 与 `/knowledge/**` → `/hub`，`/admin` 与 `/admin/**` → `/`，`/quiz/local` → `/hub?mode=quiz`，`/recite/local` → `/hub?mode=recite`——App 里没有知识点、后台，也没有「单份本地题库」。反过来，网站构建里没有这两页：`nuxt.config.ts` 的 `pages:extend` 钩子把 `/app/*` 从路由表里摘掉了（页面文件不进网站产物，连带的 Capacitor 插件也不会被带进部署包），访问由 `routeRules` 302 回首页。两个页面顶部的 `navigateTo('/', { redirectCode: 302 })` 只是双保险。

**SEO**：每个页面在 setup 顶层调一次 `usePageSeo({ title, description, … })`（[composables/README.md](../composables/README.md#usepageseots--页面-seo)），标题、描述、规范链接、分享卡片、结构化数据都由它配齐。不收录的页面（两个后台页、两个本地题库页）传 `noindex: true`。

每个页面都遵守同一个套路：**顶部面包屑 → 章节标题 → 内容**（首页、登录页除外），外壳（页头、页脚）在布局里，页面只写内容区。

---

## `index.vue` — 首页（163 行）

两份设计稿的首页结构差太多（PC 是两屏满屏的 hero，手机是普通滚动的卡片流），一份 DOM 适配不了，所以**两套 DOM 都渲染，由 `app.css` 按 768px 二选一显示**：

- `.home-pc`：第一屏全屏 hero（标题、竖排题款 `.hero-poem`、朱印 `.gf-seal-svg`），第二屏三张入口卡（答题 / 背诵 / 知识点）。
- `.home-mobile`：圆角 hero 卡 + 「开始答题」按钮 + 纵向入口卡 + 更多入口（管理后台 / 版本发布）。

三个入口都指向 `/hub?mode=…`。首页标题「竹简学习台 · 题库学习工具」自己带了站点名，所以 `usePageSeo({ bareTitle: true })` 不再补「· 竹简学习台」后缀。

两套 hero 的导语下方各有一个**「喜欢的可以赞赏一下」**入口（2026-12-28 用户要求），导语也按同一要求只保留「把一套套题库，写成可以慢慢翻阅的竹简。」一句。入口是个写共享状态的小字按钮（`useState('reward-open')`），打开全局的 `RewardModal`（挂在 `app.vue`）；页脚「关于」栏里的入口打开的是同一个弹窗。

导语与赞赏入口之间是**公告跑马灯**（`HomeNotice`，2026-12-28 用户要求）：胶囊形色块，启用中的公告连成一条从右往左循环滚动，数据 `GET /api/notices`（服务端直出）；没有启用的公告时整块不渲染。PC 上宽 25dvw，手机占满卡片。公告在后台「公告」页签管理。

**App 构建下的差异**（`const isApp = __APP_BUILD__`，PC 与手机两套 DOM 都改了）：副标题与口号去掉「知识点」；第三个入口卡「知识点」换成「题库」（`/app/banks`，按科目管理本机题库，可从服务器、本地文件或粘贴的 JSON 导入）；PC hero 的第二个按钮：网站是 **GitHub**（外链新开页；2026-12-30 用户要求把「进入后台」换掉，后台入口保留在「更多」的「管理后台」、页头、页脚与底部导航里），App 是「题库管理」；手机「更多入口」里的「管理后台」换成「服务器管理」（`/app/servers`）；公告不再是本站接口，而是**所有已添加服务器的公告合在一起**（`useNotices.ts` 的 App 分支）。

**样式不对时**：先确认是哪一套 DOM（看窗口宽度与 `.home-pc` / `.home-mobile` 的 `display`），再去 `app.css` 的「首页双形态」一节。

## `hub.vue` — 学习页（110 行）

`?mode=` 决定当前功能 Tab；组件 `ModeTabs`、`SubjectCard`、`LocalBankCard`（仅答题 / 背诵模式）、`LocalBankModal`；取数用 `useSubjects()`。

**SEO**：标题按模式变（「答题 · 选择科目」「背诵 · 选择科目」「知识点 · 选择科目」），描述里列出当前模式收录的科目与题库数。三个模式是同一个页面的三个地址，规范链接统一指到 `/hub`（`usePageSeo({ path: '/hub' })`），只让搜索引擎收录一个。注意 `/hub` 是预渲染的：`/hub?mode=recite` 直出的仍是答题模式的 HTML，切到背诵模式后的标题与内容是水合后才变的（会执行 JS 的搜索引擎看得到，不执行的只看 `/hub` 这一个地址，没有影响）。

**只显示当前模式下有内容的科目**（`visibleSubjects`）：答题 / 背诵模式看该科目有没有题库，知识点模式看有没有资料。副标题里的「共 N 科 · N 套题库 · N 题」也只统计这些科目；一个都没有时显示「这个模式还没有内容，请先在管理后台上传。」

切换 Tab 只改网址里的 `?mode=`，组件不会重建——所以传给 `LocalBankCard` / `LocalBankModal` 的 mode 必须是 getter（见 composables README）。

**水合结束后会重取一次科目列表**：`/hub` 是构建时预渲染的，直出的 HTML 和随附数据是构建那一刻的快照；后台上传题库、新增科目后，靠这一次重取让页面显示最新内容，不用重新构建。写法必须是 `onNuxtReady(() => refresh())` 而不是 `onMounted`——水合还没结束时调 `refresh()` 会被 Nuxt 用随附的缓存数据直接打发、不发请求（详见页面内注释）。

**「加载中…」只在还没有任何数据时出现**（`v-if="pending && !subjects.length"`）：重取会让 `pending` 短暂为 true，若此时把科目卡网格换成「加载中…」再换回来，重建的网格会错过入场动效的观察而一直透明，所以有数据时重取是静默的。

**App 构建下的差异**：功能 Tab 只有答题 / 背诵两个（给 `ModeTabs` 传 `:modes`），没有知识点；科目不请求接口，由本机题库索引聚合出来（`useSubjects` 的 App 分支），所以也不需要上面那次重取；「本地题库」卡与导入弹窗（`LocalBankCard` / `LocalBankModal`）在 App 里不渲染（`v-if="!isApp"`）。**学习页不放入口卡**（2026-12-30 用户定：原来挂在这里的「本机题库」入口卡 `AppLibraryCard` 已删除，导入题库只在题库管理页 `/app/banks`），所以这一页现在**没有任何 App 专属的异步组件**。以后若要在这一页挂 App 专属组件，写法是 `__APP_BUILD__ ? defineAsyncComponent(() => import(...)) : null`——**条件必须直接写构建期常量**，写成 `isApp ? …` 的话动态 `import` 消不掉，网站产物里会留下惰性 chunk。没有题库时的文案是「本机还没有题库。到「题库」页导入：可以整科从服务器下载，也可以选本地文件或粘贴 JSON。」

## `quiz/[subject].vue` — 答题页（314 行）

**页面结构**：面包屑 → 顶部进度行 `.qz-top` → 左侧栏（PC）/ 设置弹窗（手机）+ 题卡。
顶部进度行只放「第 N 题 · 共 M 题」（逐题模式）；手机端另显示题库名和设置齿轮。**没有逐题答题卡，也没有统计条**（用户要求）。全局模式下题号显示在每张紧凑卡上。旧站有的「重新洗牌」已按要求去掉，PC 与手机两端一致。

**科目概况 `.qz-intro`（SEO 的关键，别改成只在客户端显示）**：题库列表已到、第一套题的正文还没回来时，主栏显示「h1：{科目} · 答题练习 + 共 N 套题库 · M 题 + 题库清单」。服务端直出的 HTML 里就是这一块——搜索引擎靠它读到这一页是哪一科、有哪些题库、页面标题（h1）；原先直出的是一句「这个科目还没有题库」，既不准确也没有标题。水合后正文一到就换成题卡。这一科真的没有题库时才显示「这个科目还没有题库」。`/quiz/local` 不显示概况，并且 `noindex`。

**用到的**：组件 `QuizSidebar`（PC，`v-if="!isMobile"`）、`QuizSettings`（手机，底部弹窗）、`QuestionCard`、`UiModal`（提交结果 / 清空错题确认）；composables `useSubjects`（科目名）、`useBanks`（题库列表）、`useQuizSession`、`useLocalBank`、`useBreakpoint`、`useToast`。

**数据流**（都在 `<script setup>` 里，自上而下）：

1. `useBanks()` 拿到该科目的题库列表（`GET /api/banks?subject=&mode=quiz`；**服务端就取好**，直出的 HTML 里下拉与科目概况已列全题库名）；
2. 列表到了 → 恢复上次用的题库，没有就选第一套（`watch(banks)`）；
3. `bankId` 一变 → `loadBank()`：两条路最后都走 `loadBankContent(id)`（`useBanks.ts` 导出）——服务端题库 `GET /api/banks/{id}` 读正文；App 读本机文件（**整页 0 个接口请求**）；本地题库直接读 `useLocalBank` 的内存态。
4. 正文到了 → `session.applySettings()` 按设置重建本轮题目队列。
   切库时用自增序号 `loadSeq` 丢弃晚到的旧请求。

**浏览器里存的**：

| 键 | 内容 |
|---|---|
| `zhujian.serverProgress.quiz` | 服务端题库的作答进度，按题库 id 分桶：`{ [题库id]: { [题号]: 进度 } }` |
| `zhujian.lastBank.quiz.{科目}` | 上次打开的题库 id |
| 本地题库的题与进度 | 由 `useLocalBank.ts` 管（`zhujian.localBank.quiz` / `zhujian.localProgress.quiz`） |

**`/quiz/local` 的特判**：没有服务端题库列表可等（接口返回空），所以 `bankId` 的初始值直接是 `'local'`，后面的 `watch` 加 `immediate`。

**App 构建下**：题库列表 `useBanks()` 也不是接口，而是本机题库库里该科目、该模式的题库（`useAppLibrary` 按科目码 + 模式筛）；侧栏 / 设置弹窗里的「本地题库」一项强制不显示（`has-local` 传 `false`——App 用的是科目下的多套题库，不再有「单份本地题库」）；没有题库时提示「这个科目在本机还没有题库，去学习页导入」（这是页面里现有的文案；学习页现在已经没有导入入口，实际要去「题库」页 `/app/banks` 导入，这句文案还没跟着改）。作答进度与「上次打开的题库」仍是上表那两个键，按本机题库 id 分桶。

## `recite/[subject].vue` — 背诵页（201 行）

题库下拉 + 遮挡模式开关 + 背诵卡；键盘 ← → 和滑动都能翻页。只取题库里 `type === 'short'` 的题。

与答题页一样有**科目概况 `.qz-intro`**（服务端直出，h1「{科目} · 背诵练习」+ 题库清单），`/recite/local` 不显示且 `noindex`。

组件 `ReciteModeSwitch`（PC 在左侧栏 `.qz-side`，手机在卡片下方 `.rc-modebar`）、`ReciteCard`；composables `useBanks`、`useReciteSession`、`useLocalBank`、`useSubjects`、`useBreakpoint`、`useToast`。

存储：`zhujian.lastBank.recite.{科目}`（上次题库）。`/recite/local` 的特判与答题页相同。**App 构建下**与答题页一样：列表来自本机题库库、正文走 `loadBankContent(id)` 读本机文件，没有「单份本地题库」那一项。

## `knowledge/[subject].vue` — 知识点页（61 行）

`await useFetch('/api/knowledge', { query: { subject }, watch: [subject] })`：**服务端就把数据取好**，首屏直接出列表；换科目时按 `subject` 自动重取。组件 `KnowledgeList`；`useSubjects()` 取科目名。标题里的「N 份资料」来自接口返回的条数。描述里会带上资料名（「PDF 文件 2 个（电力法律法规题库2025、电力法规课堂笔记）」），别人搜资料名时能对上。

## `release.vue` — 版本发布页（公开，187 行）

数据源是 `useReleases()`（`composables/useReleases.ts`）：**网站**走 `GET /api/releases`（服务端取好）；**App** 从默认服务器（服务器列表第一台）跨域拉取，没添加服务器时提示「先去『服务器』页添加一台」。页面结构：横幅（副标题 + 「当前网页版本 · 当前客户端」一行）→ **最新版本面板** → 历史版本列表。更新日志用 `renderMarkdown()` 渲染成 HTML。没有任何版本时显示空状态。

**发布不一定带安装包，还有网页版本**（2026-12-28 用户要求），所以每条发布按「是否含网页版本（`has_web`）」和「有没有安装包」显示平台标签：网页版本 / 客户端 / 网页 + 客户端（`platformLabel()`）。

**左侧「最新版本」面板按平台分板块**（2026-12-28 用户要求：不只显示一个最新版本，而是网页版、APK、EXE 各显示自己最新的那条）：`blocks` 依次取最新一条 `has_web = 1` 的发布（板块「网页版」）、最新一条带 `apk_file` 的（「Android APK」）、最新一条带 `exe_file` 的（「Windows」）。**哪一类一条都没有，整块不显示**——现在没有 EXE，就只有网页版和 APK 两块。每块：平台胶囊 + 版本号 + 发布日期（安装包块另有大小的，APK 块带 APP 版本号）+ 入口按钮（网页版是「打开网页版」链到本站首页，安装包是 `/api/releases/download/apk|exe/{文件名}`）+ 更新说明 + 规格表（系统要求 / SHA-256，只有安装包块有）。同一条发布同时带网页版和安装包时，更新说明只在先出现的那块写一次，后一块写「更新说明与上方相同」。「安装包经管理员签名发布」那句只在有任何安装包块时出现。
- 横幅里的「当前网页版本」= 最新一条 `has_web = 1` 的发布（`webVersion`）；「当前客户端」= 最新一条带安装包的发布（`clientVersion`）。
- 只带热更新包、没有安装包的发布不在发布页给手动下载（热更新由 APP 自己完成），历史列表里显示一句说明；面板上一块都没有时显示「目前只有热更新包」。

**下载链接**：地址一律 `origin + /api/releases/download/…`——网站里 `origin` 是空串（同域），App 里是默认服务器的域名；并带 `target="_blank" rel="noopener"`（网站里新标签打开；App 里由启动插件接管，交给系统浏览器——WebView 里直接点下载链接没有反应）。**App 构建下横幅多一行「本机版本」**（`useState('app-info')`，来自原生壳的 `App.getInfo()`）。

## `app/banks.vue` — 题库管理（仅 App，482 行）

App 的「后台」：管**本机**的科目与题库（2026-12-30 用户定，App 以本地为主；题库按「科目」管理，界面上不出现「文件夹」）。数据与操作全在 `useAppLibrary()`，页面只负责摆界面。

- **两级视图**（`activeSubjectId`）：空串 = 第一级**科目列表**；某个科目的 id = 第二级**该科目的题库列表**。面包屑相应是「首页 › 题库」与「首页 › 题库 › {科目名}」。当前科目被删掉后自动回到科目列表。
- **Tab 只在第二级**（2026-12-30 用户定：科目列表不先显示答题 / 背诵，点进科目后才显示）：与学习页同一个组件 `ModeTabs`（`label="题库类型"`，传 `class="banks-mode-tabs"` 收紧全站 `.hub-tabs` 的外边距），放在第二级卡片内、科目标题下方。Tab 只决定第二级列出的题库（只列当前类型）。
- **工具栏**：「导入题库」始终显示；「新建科目」只在第一级显示。新建科目成功后直接进入该科目的第二级。
- **第一级 · 科目卡**（`.banks-grid` 弹性网格：宽屏三列并排、每张宽度固定为三分之一，与学习页的科目卡一致；≤768px 单列）：每张 `div.c-card.banks-card` 的主体是一个撑满的按钮（点哪儿都能进去），右上角是印章 `gf-seal`，下面是科目名、`cardStat(f)` 算出的那一行（「答题 4 套 · 背诵 1 套 · 122 题」，哪类没有就不写；一套都没有写「还没有题库」并变淡，`is-empty`）与一句简介，底部「编辑 / 删除」两个按钮常显（手机没有悬停）。**删除科目会连带删掉它下面的全部题库**（用户定：有题库也允许直接删，一个个删太麻烦）：确认框里写明会删几套、几题、作答记录与错题本一并清除、不可恢复（数字来自 `deleteSubjectInfo`）。
- **第二级 · 题库列表**（`div.c-card.banks-main`）：头部有「‹ 所有科目」返回按钮（`.banks-back`，图标用 `#i-chevron-right` 翻转）、印章 + 科目名 + 简介（没有简介时显示「N 套题库」，不分类型）+「编辑科目」，再往下是 Tab；每行是标题、「N 题 · 来自 {来源} · {日期} 导入」（来源是服务器名、「本地文件 · 文件名」或「粘贴导入」），操作是「打开」（链到 `/${b.mode}/${b.subjectId}`）、「移动到…」（换科目的弹窗）、「删除」（确认框写明：会删掉这套题库的 N 道题、作答记录与错题本一并清除、不可逆、需要时可重新导入）。
- **导入弹窗**：`<ImportBanksModal v-model:open="importOpen" :initial-mode="mode" :initial-subject="activeSubjectId" />`——题库类型跟着 Tab，「放到哪个科目」默认是正在看的那一科。
- **弹窗**：新建 / 编辑科目（名称 / 印章字 / 简介，共用一个表单）、删除科目、移动题库、删除题库，都是工具栏或卡片上的按钮打开 `UiModal`；导入走 `ImportBanksModal`。
- 所有失败都是 `Error` 实例 → `toast.push(message, 'err')`，不抛异常。写盘失败时数据层已经回滚，界面上不会出现「没存上却显示出来了」的东西。

网站构建里不打包这一页（见上面「路由规则」）。

## `app/servers.vue` — 服务器管理（仅 App，221 行）

添加多台服务器：**名称 + 地址 + App 密钥**（密钥就是服务器环境变量 `NUXT_APP_KEY` 的值，网页版同域访问不需要它）。交互沿用后台的偏好——新建 / 编辑走「工具栏按钮 + 弹窗」，删除弹确认并写明影响。

- **地址**：没写协议默认补 `https://`，去掉末尾斜杠（`normalizeServerUrl`）；`http://` 地址会提示「不加密，密钥会明文传输」。
- **测试连接**：列表每项一个按钮，弹窗里也有一个（测的是表单里当前填的内容，不必先保存）。做法是拉一次 `GET /api/subjects`（公开接口里最轻的），能回来说明地址对、密钥对、跨域放行；成功显示「连接正常，共 N 个科目」。
- **删除**：只从列表移除，「已经导入到本机的题库会保留」。
- 列表存在 WebView 的 localStorage（`zhujian.app.servers`，密钥明文）；修改后全 App 立即可见（模块级 `ref`，见 `useAppServers.ts`）。

网站构建里同样不打包这一页。

## `admin/index.vue` — 管理后台（26 行）

`definePageMeta({ layout: 'admin', middleware: 'admin-auth' })`，并用 `usePageSeo({ …, noindex: true })` 禁止收录（响应头另有一道 `X-Robots-Tag`，也不进站点地图）。按 `?tab=` 渲染六个页签组件之一（题库 / 公告 / 发布 / 密钥 / 审计 / 用户，默认 `bank`）：

| `?tab=` | 组件 | 谁能看 |
|---|---|---|
| `bank` | `BankManager` | 所有管理员 |
| `notice` | `NoticeManager` | 登录 |
| `release` | `ReleaseManager` | 仅超管 |
| `key` | `KeyManager` | 所有管理员 |
| `audit` | `AuditTable` | 所有管理员 |
| `user` | `UserManager` | 所有管理员（管理员列表部分仅超管） |

面包屑、侧栏 / 顶部页签在 `layouts/admin.vue` 里；本页只输出页签内容。

**WebMCP 管理类工具只在本页注册**：`useAdminWebMcpTools(me, isSuper)`（见 [composables/README.md](../composables/README.md#usewebmcpts--webmcp-工具注册)）。能进到本页说明已登录，所以工具随页面出现；退出或离开后台自动注销。

## `admin/login.vue` — 后台登录页（48 行）

`definePageMeta({ layout: 'default', middleware: 'admin-guest' })`。表单：姓名 + 密码 → `POST /api/admin/login` → 成功跳 `/admin`；失败用 toast 提示（服务端对「账号不存在」和「密码错误」返回同一句话，防枚举）。同样 `noindex`。
