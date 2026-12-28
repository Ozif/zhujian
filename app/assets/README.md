# app/assets/ — 样式

> 目前只有 `css/` 一个子目录，四个样式文件。**加载顺序写死在 `nuxt.config.ts` 的 `css` 数组里，后面的覆盖前面的**，顺序不能换。上层文档见 [`../README.md`](../README.md)。

## 四个文件，按加载顺序

| 顺序 | 文件 | 行数 | 来源 | 能不能手改 |
|---|---|---|---|---|
| 1 | `tokens.css` | 580 | 设计稿 `claude-base.css` + `themes/ink.css` 原样平移 | 不改 |
| 2 | `guofeng.css` | 644 | 设计稿国风层原样平移（两稿完全一致，只放一份） | 不改 |
| 3 | `design.css` | 650 | **自动生成**：`node scripts/gen-design-css.mjs` 从两份设计稿的 `index.html` 生成 | **不能**，改了下次生成就没了 |
| 4 | `app.css` | 758 | 项目手写补充 | **日常改样式就改这里** |

### `tokens.css` — 设计变量

`--surface-*`（纸面）、`--text-*`（墨色）、`--accent`（朱砂）、`--line`、`--radius-*`、`--gap`、`--font-*`……以及通用组件类 `.c-btn`、`.c-card`、`.c-wrap`、`.c-section`、`.c-chip`、`.c-icon` 等。明暗两套：亮色在 `:root`，暗色在 `[data-mode="dark"]`。**规则：后面三个文件与组件里禁止裸写 hex 颜色，一律引用这里的变量。**

### `guofeng.css` — 国风通用层

传统色板变量（`--gf-*`）、字体栈、三个融合级别（`data-gf-level`：点墨 / 题画 / 长卷）、纸纹与绢纹、以及国风原子：印章 `.gf-seal`、竖排与题款 `.gf-poem`、装裱框、手卷、回纹云纹等图案、笔触分隔线 `.gf-brush-rule`、章节标题 `.gf-chapter`、山水 `[data-gf-mountains]`、场景容器 `.gf-scene`。

两个容易踩到的通用规则：

- `.gf-scene > :not(.gf-mountains,.gf-pattern){position:relative;z-index:1}`——场景容器的直接子元素会被统一设成相对定位，**特异性压过页面级的 `position:absolute`**，需要绝对定位的背景层要提高特异性写（见 `app.css` 的 `.hero > .hero-bg`）。
- `html:has(> body .c-nav){scroll-padding-top:…}`——滚动定位要避开吸顶页头；设计稿写的是 96px。v2.0 起页头不再吸顶，`app.css` 末尾把 `scroll-padding-top` 归零。

### `design.css` — 设计稿页面级样式（生成物）

结构见文件头部注释：PC 稿内联样式原样 + 末尾一个 `@media (max-width:768px)` 块（移动稿与 PC 不同的、移动稿独有的规则）。页面用的类名都在这里：

| 前缀 | 页面 |
|---|---|
| `c-` | 通用：导航 `.c-nav`、页脚 `.c-footer`、卡片 `.c-card`、网格 `.c-grid-3`、章节 `.gf-chapter`、面包屑 `.crumbs` |
| `hub-` | 学习页 |
| `qz-` | 答题页（题卡 `.qz-card` / 紧凑卡 `.qz-mini`、选项 `.qz-opt`、侧栏 `.qz-side`） |
| `rc-` | 背诵页（`.rc-seg` 被遮句、`.rc-answer`、`.rc-modes` / `.rc-modebar`） |
| `kn-` | 知识点页（`.kn-row`、`.kn-group`） |
| `pub-` | 发布页（`.pub-banner`、`.pub-history`） |
| `adm-` | 后台（`.adm-side`、`.adm-tabs`、`.adm-table`、`.adm-idcard`） |
| `snap-`、`hero-` | 首页（`.snap-screen` 两屏各自的满屏高度、`.hero-bg` 首屏背景；两屏之间的 scroll-snap 吸附已在 `app.css` 关掉） |
| `topbar`、`tabbar` | 移动端页头与底部导航 |

两份设计稿对不上的地方（例如 PC 稿只写了样式没画结构），**不改这个文件**，在 `app.css` 里补，并写明原因。

### `app.css` — 项目补充样式（手写）

只写设计稿里没有的部分。按文件内的分节标题：

| 分节 | 管什么 |
|---|---|
| 页头双形态切换 | `.site-nav-pc` / `.site-nav-mobile` 二选一；竹条装饰只在 PC |
| 链接卡片兜底 | 卡片链接去下划线；窄屏隐藏面包屑；宽屏下科目卡改成弹性排布（有几科占几份、相邻排列，只剩一两科时既不撑大也不隔开一整列） |
| 布局骨架 | `.site` / `.site-main`；窄屏先隐藏 PC 侧栏 `.qz-side`、`.adm-side` |
| 弹窗 `UiModal` | 遮罩、卡片、手机底部浮层（限高 85dvh，内容区滚动，「确定」始终可见）、进出动画。**手机的进场动画是从屏幕底部整块滑上来**：Vue 把过渡类加在 `.ui-modal-root` 自己身上，所以覆盖 PC 位移的规则要连写成 `.ui-modal-root.is-mobile.ui-modal-enter-from .ui-modal`；写成后代选择器匹配不到，手机就会退回 PC 的 16px 位移。**正文里相邻两块之间固定 14px**（`.ui-modal-body > * + *`，并清掉子元素自带的上下外边距）——`.c-field` 自己没有外边距，不加这条，「添加链接」「添加管理员」弹窗里的输入框会贴在一起；手机端弹窗里的输入框高度统一 44px（`.c-input` 基础样式是 40px） |
| 轻提示 `UiToast` | 底部居中的提示条 |
| 本地题库导入弹窗 | 已导入态卡片（主体链接 + 「替换」按钮）、文件选择行、粘贴文本框、错误列表 |
| 答题页补充 | **PC 侧栏收紧间距**（`.qz-side-quiz`，只对宽屏生效；侧栏本身不再吸顶，见文件末尾「滚动吸附全部去掉」，高度由内容撑开、随页面滚）；填空 / 简答输入、代码块、图片、揭示后的对错态、顶部进度行 `.qz-top`；**科目概况 `.qz-intro`**（题库正文未到时主栏显示的「h1 + 题库清单」，服务端直出的就是它，搜索引擎靠它读到科目与题库，外观对齐题卡 `.qz-card`） |
| 背诵页补充 | 段落、固定显现态、题图 |
| 知识点宽屏行布局 | PC 上标题与元信息排成一行（PC 稿只有样式没有结构，按意图补的）。元信息 `.kn-row-meta` 允许在任意位置断行并可在行里收缩：后台知识点页把链接类资料的整条网址显示在这里，网址没有可断行的空格，不加这条手机上会把整页撑宽 |
| 后台补充 | 同步报告卡、JSON 编辑器、密钥明文、版本卡；**题库页工具栏的科目下拉** `.adm-toolbar > .adm-subject`（宽屏限宽 200px，窄屏占满一行；知识点子页签带「科目」标签的 `.c-field` 窄屏同样占满一行） |
| 首页双形态 | `.home-pc` / `.home-mobile` 二选一；首屏层叠；题款 + 印章；窄屏章节标题改两列网格；页脚窄屏单列 |
| 页脚：赞赏 | 「喜欢的可以赞赏一下」入口（`.reward-link`，页脚与首页 hero 共用：按钮复位成一段小字，hero 里 13px 紧跟导语下方；页脚悬停对齐页脚链接、hero 悬停是 accent）+ 赞赏码弹窗图 `.reward-img`（宽 280px 上限、圆角；弹窗是全局的 `RewardModal`） |
| KaTeX | 隐藏无障碍 MathML、公式横向滚动 |
| 后台补充（二） | PC 侧栏末尾的退出链接；**手机顶部页签栏**：外层 `.adm-tabs-top`（通栏 + 右端固定的「退出」按钮）+ 内层 `.adm-tabs-scroll`（页签在它里面横向滚动），窄屏把 `.adm-shell` 改回 `align-items: stretch`（否则纵向排列后子元素不被拉伸，页签条有多宽占多宽、把整页撑宽）；发布日志的 Markdown 排版 |
| 滚动吸附全部去掉 | 2026-12-28 用户要求「PC端和移动端的所有滚动吸附全部去掉」。集中覆盖、放在文件最后：PC 页头 `.c-nav`、移动页头 `.topbar` 由 `sticky` 改 `relative`（保留层叠关系）；答题 / 背诵 / 知识点侧栏 `.qz-side` 改 `static`；`html` 与首页 `.snap-screen` 的 `scroll-snap` 关掉；后台页签栏 `.adm-tabs` 及其按钮的横向 `scroll-snap` 关掉；给吸顶页头让位的 `scroll-padding-top` 归零。底部 TabBar 与弹窗是 `position: fixed`，不属于吸附，没动。要恢复某一处，删掉对应的覆盖即可 |

手机页签栏的「退出」必须放在滚动区 `.adm-tabs-scroll` **外面**：放进去的话要么得滑到最右才看得到，要么吸附在右缘时盖住底下的页签。

发布支持网页版本的两条小规则也在「后台：设计稿没有的补充」一节：`.pub-current`（发布页横幅里「当前网页版本 · 当前客户端」一行）、`.pub-kind.adm-tabs`（后台发布表单的「发布类型」借用页签按钮外观、去掉页签条的下边距）。

后台知识点列表行的「删除」按钮要**直接放在 `.kn-row` 下**（设计稿就是这样，前台 `KnowledgeList.vue` 也是），不要套 `.adm-row-actions`：那条手机端规则是 `flex: 1 1 100%`，本意给可换行的 `.quiz-card` 用，放进不换行的 `.kn-row` 会把标题挤成 0 宽、按钮撑满整行压在文字上（2026-12-28 用户反馈的手机端问题）。

写这里的规矩：颜色只用 `tokens.css` 的变量，不写裸 hex；类名沿用设计稿前缀；不要重写 `design.css` 已有的组件，要覆盖时注意特异性（设计稿的规则有的特异性很高，必要时提高一级选择器，并在注释里写明压的是哪条）。

## 改样式的标准流程

1. 拿类名在 `design.css` 里找到对应的规则，看清选择器与媒体查询；
2. 设计稿本身有 → 不要改，是结构或类名没对上，改模板；
3. 设计稿没有或两稿冲突 → 写进 `app.css` 对应分节，注释写原因；
4. 两端都要看：PC 宽屏 + 手机宽度（DevTools 设备模拟，宽度 ≤ 768 就是移动布局）。
