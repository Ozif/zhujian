# app/composables/ — 可组合函数（页面的逻辑层）

> 页面里「怎么取数、怎么判分、怎么存」的逻辑都在这里，页面只是把它们和组件串起来。Nuxt 自动导入本目录的导出，页面里直接写函数名（类型要 `import type`）。上层文档见 [`../README.md`](../README.md)。

**同一套页面要跑在两种构建里**（网站 / App，见根 README「App 形态」），所以取数的 composables 分两类：标「双实现」的，函数签名一样、内部按 `__APP_BUILD__` 各走各的——网站请求本站接口，App 读本机或跨域请求用户添加的服务器；标「仅 App」的是 App 才有的新模块。

## 一览

| 文件 | 一句话 | 谁在用 |
|---|---|---|
| `useBreakpoint.ts` | 全局断点 `isMobile`（≤768px） | 答题页、背诵页、后台壳……所有要做双形态的地方 |
| `useSubjects.ts` | 科目列表（含各模式题库数 / 题目数）。**双实现**：网站 `GET /api/subjects`；App 从本机题库索引聚合 | `hub` / `quiz` / `recite` / `knowledge` 四个页面 |
| `useBanks.ts` | 题库列表（网站服务端就取好）+ 读正文 `loadBankContent`。**双实现**：App 读本机文件。导出题库的类型 | `quiz` / `recite` |
| `useQuizSession.ts` | 答题会话：题目队列 / 本轮题数 / 答题记录回填 / 答题卡跳题 / 判分 / 错题本 / 提交统计 | `quiz` |
| `useReciteSession.ts` | 背诵会话：句切 / 遮挡三模式 / 翻页 | `recite` |
| `useLocalBank.ts` | 浏览器本地题库（单份，存在 localStorage，永不入库）。**仅网站**——App 用 `useAppLibrary` | `hub` / `quiz` / `recite`（网站构建） |
| `useAppServers.ts` | **仅 App**：服务器列表（地址 + App 密钥）与带密钥的跨域请求 `appFetch` | App 的服务器页、题库管理页、导入弹窗、公告、发布页 |
| `useAppLibrary.ts` | **仅 App**：本机题库库——科目 + 题库索引文件、从服务器 / 本地文件 / 粘贴 JSON 导入并落盘 | App 的题库管理页、导入弹窗、学习页、答题 / 背诵页 |
| `useAdmin.ts` | 后台登录态与角色 | 两个路由中间件、登录页、后台壳与页签 |
| `useToast.ts` | 轻提示 | 各页面 |
| `useGuofeng.ts` | 设计稿动效的 Nuxt 适配 | `app.vue` |
| `useWebMcp.ts` | 把 WebMCP 工具注册到 `document.modelContext`（公开工具全站挂；管理类工具凭本浏览器记住的 AI 密钥挂），并管理那把密钥。**仅网站** | `app.vue`、`components/admin/KeyManager.vue` |
| `useNotices.ts` | 公告数据源。**双实现**：网站 `GET /api/notices`；App 聚合所有服务器的公告 | `components/home/HomeNotice.vue` |
| `useReleases.ts` | 版本发布列表。**双实现**：网站 `GET /api/releases`；App 从默认服务器拉 | `release` |
| `usePageSeo.ts` | 页面 SEO 一次配齐：标题 / 描述 / canonical / 分享卡片 / robots / 结构化数据。App 里只留标题 | 除后台外全部页面、两个后台页、错误页 |

---

## `useBreakpoint.ts` — 断点

`useBreakpoint()` → `{ isMobile, isReady }`。

- 断点 **768px**，必须与 CSS 一致（`design.css` 末尾的移动端覆盖块、`app.css` 的双形态切换都是 `@media (max-width:768px)`）。两边不一致时，中间那段宽度会出现「CSS 已是手机布局、JS 却还渲染着 PC 侧栏」。
- **服务端渲染时一律按 PC 输出**（`isMobile = false`），客户端挂载后再按真实宽度修正——否则水合不匹配。代价是手机首帧会先输出 PC 形态再被替换，所以 PC 专属侧栏在 `app.css` 里又用 CSS 先隐藏了一层兜底。

## `useSubjects.ts` — 科目列表

`useSubjects()` → `{ subjects, pending, error, refresh }`，数据来自 `GET /api/subjects`。共享状态，多个页面同时用只请求一次。科目名是异步来的，页面标题要写成函数式：`usePageSeo({ title: () => … })`。

**App 构建下**没有接口可请求：科目 = 本机题库库里的科目列表（`useAppLibrary` 的 `library.folders`；名称 / 印章 / 简介记在科目上，在题库管理页维护），`code` 就是科目的本机 id（同时是科目页的路由参数 `/quiz/<id>`），题库数与题数按 `subjectId` 聚合、按模式累计，顺序取科目创建的先后；`pending` 只在启动插件还没读完索引的那一小会儿为 true，`refresh()` 只是调一次 `load()`（索引只读一次，读过了就什么也不做——数据本来就是活的）。返回的形状与网站一致，所以页面不用区分。

## `useBanks.ts` — 题库列表与正文

`useBanks(subject: Ref<string>, mode: Ref<'quiz' | 'recite'>)` → `{ banks, pending, openBank }`

- `banks`：`GET /api/banks?subject=&mode=` 的结果（只查索引，不含题目），**在服务端就取好**（内部用 `useAsyncData`，渲染前会等接口回来）。所以直出的 HTML 里题库下拉已经列全了题库名、页面能显示「科目概况」，水合后也不用再请求一次。它是只读的计算值，页面只用 `watch(banks, …)` 和模板。
- `openBank(id)`：读一次正文，失败返回 `Error`。内部就是下面的 `loadBankContent(id)`。
- `subject` 为 `'local'` 时不发请求，`banks` 直接为空数组（本地题库虚拟路由）。
- **App 构建下**：`banks` 是本机题库库里该科目、该模式的题库（`useAppLibrary` 按科目 id + 模式筛出来的同结构行，`subject_code` 就是科目的本机 id），**没有任何网络请求**；`pending` 只在索引还没读完时为 true。

单独导出的 **`loadBankContent(id)`** 是「读一套题库正文」的唯一入口，答题页和背诵页都用它：**网站** `GET /api/banks/{id}`；**App** 调 `useAppLibrary().readBank(id)` 读本机文件（导入时已落盘，离线可用；有 6 套的内存缓存）。返回 `BankContent`，失败为 `Error`（中文说明）。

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

## `useLocalBank.ts` — 浏览器本地题库（仅网站）

`useLocalBank(mode: MaybeRefOrGetter<LocalMode>)` → `{ bank, progress, importBank, clear, saveProgress }`

网站里的「单份本地题库」：答题 / 背诵各一份，受浏览器 5MB 配额限制。**App 里不用它**——App 的题库按科目管理、不限份数，见下面两个 App 专属的 composable。

**全程 0 题库数据网络请求**：只有导入时把文本发到 `POST /api/local-bank/validate` 做一次结构校验（不落盘）。

浏览器里的四个键：

| 键 | 内容 |
|---|---|
| `zhujian.localBank.quiz` / `.recite` | 题库本体（答题、背诵各一份） |
| `zhujian.localProgress.quiz` / `.recite` | 作答进度 |

**两个坑（都踩过）**：

1. **`mode` 必须传 getter**，如 `useLocalBank(() => props.mode)`。学习页切 Tab 只改网址参数、组件不重建，传值的话 mode 会停在 setup 时的那个，把背诵题库写进答题的槽。`importBank` 内部也因此是在**校验返回之后**再取一次当前 mode。
2. **覆盖导入会清掉该模式的进度**（进度按题号存，换一套题后会错位），与覆盖确认框的文案一致。

## `useAppServers.ts` — App 的服务器列表与跨域请求（仅 App）

用户在「服务器」页添加的每一台：`AppServer = { id, name, url, key, addedAt }`（`key` 就是服务器环境变量 `NUXT_APP_KEY` 的值）。

- `useAppServers()` → `{ servers, loaded, load, add, update, remove, byId, primary }`。列表是**模块级 `ref`**（不用 `useState`：App 里常在事件处理器、异步函数里用它，那里没有 Nuxt 上下文），存在 WebView 的 localStorage（`zhujian.app.servers`，密钥明文），启动插件读一次。`primary` = 列表第一台，给「随便找一台」的场合用（发布页、给相对地址补域名）。
- `appFetch<T>(server, path)`：带密钥请求某台服务器，返回数据或 `Error`（中文说明，可直接弹给用户）。20 秒超时。**所有 401 统一改写成「App 密钥无效，请核对密钥或联系管理员」**——服务器没配密钥时回的也是 401，App 端分不出来，要分清得看服务器日志。网络层失败（断网、域名错、被浏览器跨域拦掉）都是「连接失败，请检查网络或服务器地址」。
- `remoteAssetUrl(server, path)`、`fetchImageBase64(server, url)`：拼资源地址、下载图片转 base64（导入时把题图落到本机用）。
- `normalizeServerUrl` / `isValidServerUrl`：地址规范化（没写协议默认 `https://`，去掉末尾斜杠）与合法性，服务器页的表单用。

服务端的校验规则在 [`server/middleware/app-key.ts`](../../server/README.md#middleware--http-中间件)，规则表见根 README「App 形态 → 服务器端要配什么」。

## `useAppLibrary.ts` — App 的本机题库库（仅 App）

App 的题库都在本机：**科目**是逻辑分组（只记在索引里，不对应真正的目录；题库换个科目只是改索引里的一项，不挪大文件，也没有中文文件名的问题），正文与图片是 App 私有目录下的文件（读写经 `utils/app-storage.ts`）。2026-12-30 用户定：题库按「科目」管理，界面上不出现「文件夹」——存储 JSON 里的键名仍是 `folders`（已导入的旧索引里就是这个键，换个名字会让旧数据读不出来）。文件布局：

| 路径（相对 App 私有目录） | 内容 |
|---|---|
| `banks/index.json` | `{ folders, banks }`：科目列表（`AppSubject`）+ 每套题库的元信息（`AppBank`：标题 / 所属科目 / 模式 / 题数 / 来源 / 导入时间……） |
| `banks/<题库id>` | 题库正文，与服务器题库 JSON 同结构 |
| `banks/<题库id>-assets/` | 这套题库的图片（没有图片就没有这个目录） |

`useAppLibrary()` → `{ library, ready, load, bankById, subjectById, subjectByName, readBank, createSubject, updateSubject, deleteSubject, moveBank, deleteBank, importFromServer, importLocal }`

- 类型：`AppSubject { id, name, seal, desc, createdAt }`（科目；`id` 同时是科目页的路由参数）、`AppBank { id, title, subjectId, mode, questionCount, serverId, serverBankId, serverUpdatedAt, fileName, importedAt, hasImages }`（`serverId` / `serverBankId` / `serverUpdatedAt` 只有从服务器导入的才有值，`fileName` 只有从本地文件导入的才有值）、`AppLibrary { folders: AppSubject[], banks: AppBank[] }`、`ImportResult { ok: string[], failed: { title, message }[] }`、`ImportProgress { current, total, title }`（导入进度回调的参数）、`LocalBankInput { title, content, fileName? }`（本地导入的一套输入：已经解析并校验通过）。题库正文的结构 `BankContent` 从 `useBanks.ts` 来。
- `library` 是**模块级 `ref`**（理由同上），`ready` 在启动插件读完索引后为 true。`load()` 只读一次；读入时顺带把**旧格式的索引迁移**成当前结构（题库的 `folderId` → `subjectId`；旧版记在题库上的科目名 / 印章 / 简介挪到科目上），改动了就写回磁盘。没有固定的默认科目：所属科目已经不存在的题库不会丢，迁移时归进一个自动建出来的普通科目「未分类」（它和别的科目一样，能编辑也能删）。
- `readBank(id)`：读正文，带 **6 套的内存缓存**（满了淘汰最早进去的）——同一次使用里来回切同一套题库，不用反复读文件解析。文件不存在 / 损坏返回 `Error`。
- 科目：`subjectById` / `subjectByName`（按名称找科目：远程导入时拿服务器科目的名字对本机的科目，不同服务器的同一科目归到一起）、`createSubject` / `updateSubject`（名称 / 印章字 / 简介；空名、重名、名称超过 20 个字、印章超过 2 个字返回 `Error`；印章没填时取名称首字）、`deleteSubject`（**连带删掉它下面的全部题库**：索引项 + 作答进度 + 正文与图片目录一起清。2026-12-30 用户定：有题库也允许直接删，确认框里写明几套、不可恢复即可，一个个删太麻烦）。
- 题库：`moveBank`（只改索引，不动文件）、`deleteBank`（索引项 + 作答进度 + 正文与图片目录一起清）。
- **所有改索引的操作都走内部的 `commit(next)`**：先在内存里换上新索引 → 写盘 → 写失败就把内存恢复成改之前的样子并返回 `Error`。所以界面上看到的永远等于磁盘上的，不会出现「报错了但科目 / 题库却显示出来了」（2026-12-30 真机上就是这样：写盘失败，科目却显示出来了，所以加的这一层）。删除类操作一律「先把索引写成功、再删文件」：索引写不回去就整体不动，不会留下索引没了、文件还在的半截状态。导入时若索引写失败，新导入的那套会把刚写进去的正文文件也删掉，不留孤儿文件（`putBankMeta(meta, isNew)`）。
- `importFromServer(server, rows, subjectId, onProgress?)` → `ImportResult`：逐套拉正文 → **图片本地化**（`titleImg` / `answerImg` / `analysisImg` 里的站内图片逐张下载到 `-assets/`，正文里的路径换成能直接给 `<img>` 的本机地址；第三方图床的完整 `http(s)://` 地址原样保留，看图仍需联网）→ 写 `banks/<id>` → 更新索引。**重复导入 = 覆盖更新**：按 `serverId + serverBankId` 识别同一台服务器的同一套题库，沿用原来的本机 id（作答进度按 id 存，换了 id 进度就没了），所属科目以这次选的为准。单套失败进 `failed`，不影响其它套。
- `importLocal(items, mode, subjectId)` → `ImportResult`：本地文件 / 粘贴的 JSON 走这里，不依赖任何服务器（题库 JSON 本身不带类型，`mode` 由用户选）。同一科目、同一类型下已有同名题库 = 覆盖更新，同样沿用原 id。正文里的图片地址原样保留：站内相对路径没有服务器可下载、显示不出来，`data:` 与第三方图床的完整地址可以显示。
- **本地导入的结构校验**不在这里，在导入弹窗里做：`components/app/ImportBanksModal.vue` 解析完 JSON 后直接调 `shared/utils/bank-validate.ts` 的 `validateBankPayload`（与后台上传、浏览器本地题库导入用的是同一份校验器），**不再请求 `/api/local-bank/validate`**。
- 作答进度沿用网站的键 `zhujian.serverProgress.quiz / .recite`（按本机题库 id 分桶），所以答题页的代码不用区分。

所有操作失败都返回 `Error`（中文说明），页面拿去 `toast.push(message, 'err')`。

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

**App 构建下它只做一件事**：`useHead({ title })` 然后直接返回。没有搜索引擎，规范链接 / 分享卡片 / 结构化数据都没有意义；更要紧的是它们依赖的 `useSiteConfig()` 由 `@nuxtjs/sitemap` 模块提供，App 构建不装这个模块——**App 里调它会抛「is not defined」，整个页面渲染失败**（第一个 APK 打开只有纸没有内容的真因）。这个提前返回不能删。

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

## `useNotices.ts` — 公告数据源（双实现）

`useNotices()` → `Promise<NoticeSource>`，`NoticeSource = { notices, pending, reload }`，每条是 `NoticeItem = { id, content, source? }`。组件在 setup 里 `await` 调用。

- **网站**：`useFetch('/api/notices')`，服务端取好随首屏直出。
- **App**（2026-12-30 用户定：首页公告 = 所有服务器的公告合在一起）：模块级 `appNotices`，`loadAppNotices()` 并发请求**每一台**服务器的 `/api/notices`，合并成一个列表——id 拼成 `服务器id:公告id`（不同服务器的公告 id 可能重复），每条带 `source` = 服务器名。某一台连不上不影响其它（它的公告这次就不出现）。`onMounted` 拉一次，服务器数量变化（刚添加了第一台）再拉一次。
- 踩过的坑：并发合并用的 `appLoading` 完成后**必须清空**。之前漏了，首页先于服务器列表加载完的话就永远不再重拉，公告一直是空的。

## `useReleases.ts` — 版本发布列表（双实现）

`useReleases()` → `Promise<ReleaseSource>`，`{ list, origin, noServer }`。`Release` 类型（发布记录的全部字段）也定义在这里，发布页从它取。

- **网站**：`useFetch('/api/releases')`，服务端取好；`origin` 是空串（下载链接同域）。
- **App**：从默认服务器（服务器列表第一台）`appFetch('/api/releases')`；`origin` = 该服务器的地址，页面用它拼下载链接；`noServer` = 一台服务器都没添加，页面据此提示先去「服务器」页添加。
