# app/components/ — 组件

> 页面的「积木」。**组件只负责展示和抛事件**，判分、取数、存储这些逻辑都在 [`../composables/`](../composables/README.md)，由页面串起来。上层文档见 [`../README.md`](../README.md)。

两个全局约定：

- **自动导入按文件名**（`nuxt.config.ts` 里 `pathPrefix: false`）：`components/hub/ModeTabs.vue` 的标签是 `<ModeTabs>`。文件名必须全局唯一。
- **类名来自设计稿**：`c-` 通用、`qz-` 答题、`rc-` 背诵、`kn-` 知识点、`adm-` 后台、`gf-` 国风装饰。想知道某个样式在哪定义，拿类名去 `assets/css/design.css` 搜。

## 目录

| 子目录 | 放什么 | 用在哪 |
|---|---|---|
| `global/` | 全站通用：页头、页脚、底部导航、弹窗、轻提示、图标 | 布局 + 根组件 |
| `hub/` | 学习页专用（`ModeTabs` 题库管理页也用） | `pages/hub.vue`、`pages/app/banks.vue` |
| `quiz/` | 答题页专用 | `pages/quiz/[subject].vue` |
| `recite/` | 背诵页专用 | `pages/recite/[subject].vue` |
| `knowledge/` | 知识点页专用 | `pages/knowledge/[subject].vue` |
| `home/` | 首页专用：公告跑马灯 | `pages/index.vue` |
| `admin/` | 后台六个页签及其子弹窗、题库管理的「科目」子页签 | `pages/admin/index.vue`、`layouts/admin.vue` |
| `app/` | **仅 App 构建有**：导入题库的弹窗（从服务器 / 本地文件 / 粘贴 JSON 三种来源） | `pages/app/banks.vue` |
| （根） | 跨页面的弹窗：本地题库导入（仅网站） | `pages/hub.vue` |

---

## `global/`（7 个）

| 文件 | 职责 | 要点 |
|---|---|---|
| `SiteHeader.vue` | 页头 | **双形态，CSS 控制**：PC 稿的 `.c-nav`（横向导航 + 明暗切换）与移动稿的 `.topbar`（品牌 + 页名 + 明暗切换）**两套 DOM 同时渲染**，`app.css` 按 768px 二选一显示。中间的页名由 `getPageName(当前路径)` 推算。**导航项与「当前是否高亮」不在组件里写死**，取自 `utils/app-nav.ts` 的 `getNav()` / `isNavCurrent()`——网站是首页 / 学习 / 后台 / 发布，App 是首页 / 学习 / 题库 / 服务器，同一套组件两种构建各显示各的 |
| `SiteFooter.vue` | 页脚 | 品牌栏 + 导航 + 关于 + 落款印章；PC 多列、手机单列（`app.css`）。导航同样取自 `getNav()`，**最后一项是 GitHub**（外部地址，渲染成新开页的 `<a>`；App 里由启动插件交给系统浏览器——2026-12-30 用户要求加的）。**「关于」栏**里三个入口：**WebMCP 支持**（新开页打开 `/.well-known/webmcp.md` 说明书；**App 里不显示**，那里没有这个页面）、**学生项目**（地址待定，`#` 占位 + `@click.prevent`，定下来换 `href` 即可）、**喜欢的可以赞赏一下**（写共享状态打开 `RewardModal`） |
| `TabBar.vue` | 手机底部导航 | 网站五项：主页 / 学习 / 发布 / 后台 / GitHub；App 五项：主页 / 学习 / 题库 / 服务器 / GitHub（都来自 `getNav().tabItems`）；≤768px 由 `design.css` 显示。**外部地址（以 `http` 开头）渲染成 `target="_blank"` 的 `<a>`**，不走站内路由、不参与高亮。项数不再写死：`design.css` 的 4 等分被 `app.css` 的 `.tabbar-in` 覆盖成按项数自动等分 |
| `UiModal.vue` | 弹窗骨架 | props `title`、`width?`、`center?`；emit `close`。PC 居中卡，手机底部浮层；Esc 与点遮罩关闭。样式在 `app.css`「弹窗」一节。往正文里直接放多个字段（`label.c-field`）即可，相邻两块的 14px 间距由骨架统一给，不用自己包一层表单容器。**叠层（2026-12-30）**：从底部浮层里再弹出来的一层（手机端「练习设置」上开答题卡 / 自定义题数 / 清除确认框）传 `center`，在手机上也用居中卡，不叠第二个底部浮层；每个弹窗打开时按先后拿递增的 z-index（模块级计数，写在组件顶部），后开的盖在先开的上面——**不能靠 DOM 顺序**，Vue 的 Teleport 是按锚点插内容的；Esc 只关 z-index 最大的那层 |
| `RewardModal.vue` | 赞赏弹窗 | 挂在 `app.vue`（与 `UiToast` 并排，全站一个）。开关是共享状态：`useState('reward-open')`，页脚与首页 hero 的「喜欢的可以赞赏一下」按钮都写它。内容平移自旧站：感谢支持 + 赞赏码 `public/img/zs1.png` |
| `UiToast.vue` | 轻提示渲染器 | 读 `useToast()` 的队列；挂在 `app.vue` |
| `IconSprite.vue` | 图标 svg sprite | **自动生成，勿手改**（`node scripts/gen-design-css.mjs`）。用法：`<svg class="c-icon" aria-hidden="true"><use href="#i-book" /></svg>` |

**指向 `/admin` 的链接一律带 `rel="nofollow"`**（页头「后台」、页脚「后台」、手机底部导航「后台」、首页「更多」的「管理后台」）：后台不对外收录，不让搜索引擎顺着链接把权重传过去。`npm run check:seo` 会逐页核对。（首页 hero 原来的「进入后台」2026-12-30 换成了 GitHub 外链，用 `rel="noopener"` 新开页。）

## `hub/`（3 个）

| 文件 | 职责 | props / emits |
|---|---|---|
| `ModeTabs.vue` | 功能 Tab：答题 / 背诵 / 知识点。学习页与题库管理页（`pages/app/banks.vue`）共用同一个组件 | props `mode`、`modes?`（要显示哪些 Tab；App 里没有知识点，学习页和题库管理页都只传答题 / 背诵，不传就是三个）、`label?`（这组 Tab 的无障碍名称，即 tablist 的 `aria-label`；学习页不传，默认是「学习模式」，题库管理页传「题库类型」）；emit `change(mode)` |
| `SubjectCard.vue` | 科目印章卡：科目名 + 题库数 / 题目数（知识点模式显示资料数）+ 简介 + 印章 | props `subject`（来自 `/api/subjects` 的一行；App 里是本机题库索引聚合出来的同结构行）、`mode` |
| `LocalBankCard.vue` | 本地题库卡（**仅网站**；App 的学习页不放入口卡，题库统一在题库管理页 `/app/banks` 导入与管理） | props `mode`；emit `open`（打开导入弹窗）。未导入 → 显示导入入口；已导入 → 显示题库名可点进练习，右侧「替换」按钮重新打开弹窗 |

## `home/`（1 个）

| 文件 | 职责 | 要点 |
|---|---|---|
| `HomeNotice.vue` | 首页公告 | 胶囊形色块，文字从右往左循环滚动（两份文字 + requestAnimationFrame 推轨道，速度固定 36px/s）；PC / 手机两套 hero 各一个，同一时刻只有一套可见。数据来自 `useNotices()`：网站是 `GET /api/notices`（服务端取好），**App 是所有已添加服务器的公告合在一起、每条带来源**；没有公告时不渲染；系统开了「减弱动态效果」时静止显示。**整个胶囊是一个按钮，点开弹窗按顺序列出全部公告**（2026-12-28 用户要求；弹窗用全局的 `UiModal`，底部一个「知道了」；App 里每条前面多一个来源服务器名的胶囊） |

## `quiz/`（5 个）

| 文件 | 职责 | props / emits |
|---|---|---|
| `QuestionCard.vue` | 题卡：题干 / 选项 / 填空输入 / 代码 / 图片 + 作答 + 「显示答案」+「加入错题」+ 解析区。**逐题卡与全局模式的紧凑卡都有这两颗按钮**（2026-12-30 用户要求：设计稿里紧凑卡没放，全局模式下没法看答案、没法加错题） | props `index`、`number?`（题库里的题号；与轮内序号不一样时紧凑卡头多显示「题库第 k 题」，和答题卡的数字对得上）、`q`、`optionOrder`、`modelValue`（v-model 作答）、`revealed`、`locked?`（背题模式）、`wrong?`、`compact?`（全局模式用紧凑卡 `.qz-mini`）、`bankId`（拼图片地址）；emit `update:modelValue`、`reveal`、`toggleWrong` |
| `QuizSidebar.vue` | PC 左侧栏：题库下拉 + 模式 + 本轮题数 + 题型筛选 + 顺序 + 逐题 / 全局 + 答题卡 + 确定 + 清空错题。**限高 80dvh、超出部分在侧栏内部滚动**；间距用 `clamp(最紧, 随 dvh 变化, 最松)` 跟着窗口高度走，窗口 800 高时约 603px、1366×768 笔记本约 486px，常见高度都不出滚动条（用户要求「差不多 80dvh，尽量不要超出」）。短标题的分组（模式 / 题目顺序 / 选项顺序 / 显示）用 `.qz-ctrl-row` 让标题与控件同一行；样式全在 `app.css`「答题页」一节开头，根元素多带一个类 `qz-side-quiz`，用来只调答题页、不动背诵页的侧栏。没有「重新洗牌」按钮 | props `banks`、`bankId`、`settings`、`hasLocal`、`wrongCount`、`sheet`（答题卡数据）、`currentPos`、`answeredCount`；emit `update:bankId`、`update:settings`、`apply`、`clearWrong`、`clearAnswers`、`jump(题库下标)` |
| `QuizSettings.vue` | 手机端「练习设置」底部弹窗，与侧栏同一组 props / emits，只是形态不同。点「确定」才生效并关闭弹窗。**不套侧栏那层卡片框**（弹窗标题下已经有横线划分范围），分组同样用 `.qz-ctrl-row` 收紧，390×780 下正文不出滚动条；「答题卡」按钮放底栏，与「确定」并排 | 同上 |
| `QuizCountPicker.vue` | 练习模式的「本轮题数」：20 / 50 / 100 / 自定义 / 全部（分段按钮，PC 侧栏与手机弹窗共用）。点「自定义」弹一个居中小窗填数字：只认正整数（空值 / 0 禁用确定），超过当前筛选下的题数就压到那么多，取消什么都不变，打开时焦点在输入框、回车等于确定 | `v-model:count`（`QuizSettings.count`：`'all'` 或数字）；props `max?`（当前筛选下的题数） |
| `QuizAnswerSheet.vue` | 答题卡弹窗（居中，PC 640px 宽）：一格一题、按题库原顺序排网格——答过的描红、当前题实心、不在本轮的虚框；打开时把当前题滚到中间。点题号 = 通知外层跳过去并关掉自己（外层会先让设置生效再 `jumpTo`；手机端连「练习设置」一起收起）。底栏「清除答题记录（N）」在答过题时出现，点了只是通知外层弹二次确认，答题卡不关，确认后格子实时变回未答 | `v-model:open`；props `items`（`SheetItem[]`）、`currentPos`、`answeredCount`；emit `jump(题库下标)`、`clearAnswers` |

两个设置组件都是「改草稿，点确定才生效」：改动先落在 `useQuizSession` 的 `draft` 上，点确定触发 `apply` 才复制到 `applied` 并重建题目队列（对齐旧站）。答题卡点题号的区别只是不用点确定：`jump` 先把草稿设置 `update:settings` 发出去，页面随即 `applySettings()` + `jumpTo()`。

侧栏里不要写内联 `style`：内联样式没法从 `app.css` 里调，分组间距原先就是内联的，现在都挪到了 `app.css` 的 `.qz-side-quiz` 规则里。

## `recite/`（2 个）

| 文件 | 职责 | props / emits |
|---|---|---|
| `ReciteCard.vue` | 背诵卡：题干 + 答案按段落、按句切分；被遮句是墨块，鼠标悬停或点击临时显现，点击可固定显现。答案下方的提示区标签叫**「助记」**而不是「解析」（2026-12-28 用户要求，背诵资料里这一栏本来就是口诀 / 关键词） | props `index`、`total`、`q`、`paras`（`Seg[][]`，句子 + 是否被遮）、`isPeeked`、`bankId`；emit `peek(段落, 句)` |
| `ReciteModeSwitch.vue` | 遮挡三模式（全部不遮 / 隔句遮 / 全部遮）+「重新遮挡」 | props `mode`、`compact?`；emit `change(mode)`、`remask` |

## `knowledge/`（1 个）

| 文件 | 职责 | props |
|---|---|---|
| `KnowledgeList.vue` | 知识点列表，按「PDF 文件」「链接」两组展示；PDF 行下载，链接行新开页跳转。只显示域名，不显示完整 URL | `items`（`/api/knowledge` 返回的数组） |

## `app/`（1 个，仅 App 构建里用）

App 专属组件，现在只有 `pages/app/banks.vue`（题库管理页）用它，直接当标签写（那一页只在 App 构建里存在——网站构建把 `/app/*` 整个从路由表里摘掉了，所以这个组件也不会进网站产物）。学习页 `pages/hub.vue` **不再挂任何 App 专属组件**（2026-12-30 用户定：学习页不放「本机题库」入口卡，原来的 `AppLibraryCard.vue` 已删除，导入题库只在题库管理页）。以后若要在学习页挂 App 专属组件，约定是用**异步组件**、条件里直接写构建期常量：`__APP_BUILD__ ? defineAsyncComponent(() => import(...)) : null`（不能写成 `isApp ? …`——经由变量的话动态 `import` 消不掉，网站产物里会留下惰性 chunk）。

| 文件 | 职责 | props / emits |
|---|---|---|
| `ImportBanksModal.vue` | **导入题库弹窗**（2026-12-30 用户定：不只从服务器导，来源三选一；题库按「科目」管理，不叫文件夹）。菜单栏三个来源 Tab：**从服务器 / 本地文件 / 粘贴 JSON**，三种都要选题库类型（答题 / 背诵），也都选「放到哪个科目」（可当场新建；选了「新建」的到点导入那一步才真正创建，中途取消不会留下空科目）。**从服务器**：先列科目（只列当前类型下有题库的）→ 每科可直接「**整科下载**」（本机有同名科目就用它，没有就按服务器的科目新建，再把该科当前类型下的所有题库下载进去），或点进科目勾选题库（默认不勾，可「全选」；**已经导入过的在行里标出来**，再导入会覆盖更新）→ 选放到哪个科目（本机有同名科目的默认选它）。**本地文件**：可多选（单个不超过 15MB），解析合法的默认勾上，错误逐条列在对应那一项下面。**粘贴 JSON**：可复制示例，点「解析检查」看结果（示例是 `shared/samples/` 里的旧站「示例题库」，跟着「题库类型」切换答题版 / 背诵版，与网页 `LocalBankModal.vue` 同一份；2026-12-30 用户要求）。然后是逐套导入的进度 → 结果（成功的清单 + 失败的各带原因），导入过程中不能关弹窗。**弹窗每次打开都重新拉一次服务器科目列表**（2026-12-30 修复：原来只在换服务器时拉，第二次打开列表是空的） | props `initialMode?`（打开时默认选的类型）、`initialSubject?`（「放到哪个科目」的默认值；不在本机科目列表里就忽略——题库管理页从某个科目里点「导入题库」时传当前科目）；`v-model:open` |

导入与落盘的逻辑都在 `composables/useAppLibrary.ts` 的 `importFromServer()` / `importLocal()`：**重复导入 = 覆盖更新**（从服务器来的按「同一台服务器 + 同一套题库」识别，本地文件 / 粘贴来的按「同一科目 + 同一类型 + 同一标题」识别；沿用原 id，作答进度保留）；单套失败不影响其它套。

## `admin/`（10 个）

| 文件 | 职责 | 调的接口 |
|---|---|---|
| `AdminShell.vue` | 后台壳：PC 左侧图标导航 / 手机顶部页签。props `tab`；emit `change(tab)`。发布页签仅超管可见。**退出入口两种形态都有**：PC 在左侧导航末尾；手机在页签条右端固定一个「退出」按钮，页签排在它左侧的内层滚动区 `.adm-tabs-scroll` 里横向滚动——页签再多也只滚页签栏、不撑宽页面，退出按钮始终可见、不遮页签 | — |
| `BankManager.vue` | 题库页签：答题 / 背诵 / 知识点 / **科目**四个子页签 + 上传 / 编辑 / 删除 + **同步索引**（带同步报告）+ 知识点上传 PDF / 添加 / 删除；「科目」子页签的工具栏多一个「新建科目」按钮（通过 ref 调 `SubjectManager.openCreate()`）。题库卡片的元信息里显示**上传人**（`uploader_name`，经后台上传的才有；直接放文件同步来的显示「—」）。2026-12-28 用户要求去掉了**搜索框、「导出全部」按钮，以及子页签上方「某科 · N 套 · N 题」那句说明**。知识点行的结构是 `.kn-row` > 图标 + `.kn-row-main`（标题 + 元信息）+ **直接放着的「删除」按钮**（按设计稿，不套 `.adm-row-actions`，原因见 `assets/README.md`）；工具栏的科目下拉在答题 / 背诵 / 知识点三个子页签里是**同一个** `select`（宽屏限宽 200px、窄屏占满一行，`.adm-subject`；2026-12-28 用户反馈知识点那边多了一个「科目」文字标签，已统一去掉）；科目增删改后刷新下拉，当前选中的科目被删了就切到第一个。**标题正下方显示 App 密钥**（2026-12-30 用户要求：所有管理员都能看到、点一下复制，方便填进 App 的「服务器」页）：数据来自 `GET /api/app-key`，服务器没配 `NUXT_APP_KEY` 时显示「还没有配置」，接口取不到就整块不显示；样式在 `app.css` 的 `.adm-appkey-value`（与答题页公式 `.qz-math` 同一组底色 / 圆角 / 等宽字体） | `GET/POST /api/banks`、`PUT /api/banks/put/{id}`、`DELETE /api/banks/delete/{id}`、`POST /api/banks/resync`、`/api/knowledge/*`、`GET /api/subjects`、`GET /api/app-key` |
| `AdminBankEditor.vue` | 题库上传 / 编辑弹窗：粘贴 JSON 或选文件 → 服务端校验 → 逐条错误 → 提交。props `bank`、`mode`、`subject`、`title`；emit `saved` | `GET /api/banks/{id}`、`POST /api/banks`、`PUT /api/banks/put/{id}` |
| `SubjectManager.vue` | 题库管理的「科目」子页签：科目表格（序号 / 科目名称 / 文件夹名称（科目码）/ 题库数（答题 + 背诵，带明细）/ 创建人 + 编辑 / 删除）+ **新建 / 编辑弹窗**（科目码、名称、印章字、排序、识别关键字、一句话简介；编辑时科目码不可改）。页面只留表格，「新建科目」按钮在父组件的工具栏里，通过 `defineExpose({ openCreate })` 打开弹窗。**删除是级联的**（2026-12-28 用户要求）：确认框写明「科目下的 N 套题库、M 份资料也会被一并删除，此操作不可逆」，确认后接口连同题库（含 JSON 文件）、知识点（含 PDF）一起删。任何增删改 emit `changed` | `GET /api/subjects/list`、`POST /api/subjects`、`PUT /api/subjects/put/{code}`、`DELETE /api/subjects/delete/{code}` |
| `ReleaseManager.vue` | 发布页签：新建发布表单（**发布类型三选一**：网页版本 / 客户端 / 网页 + 客户端 → 版本号 / 版本名 / 更新日志；客户端类型另有系统要求、apk / exe 拖拽区，以及手机 APP 更新要用的三项——**APP 版本号**（打包时 manifest.json 的 versionCode，传了 apk 或热更新包必填）、**热更新包 WGT**、**热更新最低兼容的 APP 版本号**）+ 历史版本（带平台标签、APP 版本号，下载链接有 APK / Windows / 热更新包三个）。**纯网页版本不要求传安装包**；客户端类型什么都不传、或该填的版本号没填，会被前端拦下 | `GET/POST /api/releases` |
| `KeyManager.vue` | 密钥页签：生成密钥 + 列表（掩码 / 删除）。工具栏只有「密钥名称」输入框和「生成密钥」按钮，两者在同一行；不再有「只读 / 读写」可选，生成的都是读写密钥。明文只在生成时显示一次——弹窗里只有密钥和一个「复制」按钮，点完复制即记到本浏览器供 WebMCP 用并关闭弹窗（用户要求，不做验证）；页面上另有一行「WebMCP 用的密钥」状态与「清除」。**只列自己创建的密钥；超管看得到全部，列表多一列「所属」标明创建者**（过滤在接口里做，见 `server/api/keys`）。列表没有「范围 / 状态」列——密钥没有吊销态，不要了就点「删除」（先弹确认框，删除后用它调接口立即失效）。说明文案写明用法：请求头 `Authorization: Bearer sk-…`，可读可写，详见 `/.well-known/webmcp.md` | `GET/POST /api/keys`、`DELETE /api/keys/delete/{id}` |
| `NoticeManager.vue` | 公告页签（需登录）：新建 / 编辑表单（内容最多 200 字、排序）+ 全部公告列表（停用·启用 / 编辑 / 删除）。首页跑马灯只显示启用中的 | `GET /api/notices/list`、`POST /api/notices`、`PUT /api/notices/put/{id}`、`DELETE /api/notices/delete/{id}` |
| `AuditTable.vue` | 审计页签：按管理员筛选 + 日志表 | `GET /api/audit`、`GET /api/admins` |
| `UserManager.vue` | 用户页签：当前管理员工作证卡 + 管理员列表（仅超管）。「管理员列表」标题与「添加管理员」按钮在**同一行**（`.adm-list-head`，2026-12-28 用户要求）。**删除是软删除**：列表里消失、不能登录、名下密钥全部删除，但数据库里的行保留（审计记录还要引用它），确认框里写明了这一点 | `GET /api/admins`、`PUT/DELETE /api/admins/{id}` |
| `AdminFormModal.vue` | 添加 / 编辑管理员弹窗。props `admin`；emit `saved` | `POST /api/admins`、`PUT /api/admins/{id}` |

## 根目录（1 个）

| 文件 | 职责 | props |
|---|---|---|
| `LocalBankModal.vue` | 本地题库导入弹窗（**仅网站**；App 的题库在题库管理页 `/app/banks` 导入，见 `app/ImportBanksModal.vue`）：示例 JSON（可折叠 / 复制，来自 `shared/samples/`，按 `mode` 给答题版或背诵版——2026-12-30 换成旧站的「示例题库」，与 App 同一份）→ 选文件或粘贴 → 校验错误逐条 → 已有题库时覆盖确认 → 写入 | `mode`（答题 / 背诵各存一份） |

校验走 `POST /api/local-bank/validate`（只发文本、不落盘），写入走 `useLocalBank().importBank()`。
