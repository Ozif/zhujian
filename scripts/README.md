# scripts/ — 开发期脚本

> 这里的脚本**不参与站点运行**，只在几种时候手动执行：第一次建库 / 从旧站搬数据（`migrate.ts`），设计稿改了之后重新生成样式（`gen-design-css.mjs`），改了 WebMCP 之后做自检（`check-webmcp.ts`），改了页面 SEO 之后做自检（`check-seo.ts`），在电脑浏览器里预览 Android App 的构建（`preview-app.cjs`），要换 Android App 的图标或启动画面时重新生成（`make-app-icons.py`）。总览见根目录 [`MAP.md`](../MAP.md)。

| 文件 | 什么时候跑 | 一句话 |
|---|---|---|
| `migrate.ts` | 部署新环境、从旧站导入、整理知识点 PDF、导入旧站发布记录 | 建表 + 种子科目 + 导入旧站数据 + 知识点入索引 + 扫 `data/` 灌索引 + 导入旧站发布记录 |
| `gen-design-css.mjs` | 两份设计稿的 `index.html` 有改动时 | 把设计稿里的内联样式与图标 svg 生成到项目里 |
| `check-webmcp.ts` | 改了 WebMCP 工具定义 / 说明书 / 鉴权之后 | 对着正在运行的站点自动验证 WebMCP 的五个环节 |
| `check-seo.ts` | 改了页面标题 / 描述 / `usePageSeo` / 站点地图 / robots / 图标之后，或上线前 | 对着正在运行的站点抓每个页面的服务端渲染 HTML，核对 SEO 的六个环节 |
| `preview-app.cjs` | 改了 App 的页面 / 导入 / 题库管理之后 | 把 App 构建产物当静态站点托管，在电脑浏览器里验 App 页面（接口走真实跨域） |
| `make-app-icons.py` | 要换 Android App 的图标或启动画面时 | 用 Pillow 画出 App 的全套启动器图标（传统 / 圆形 / 自适应前景层）与启动画面，覆盖写回 `android/app/src/main/res/`（Python 经 uv 运行，不参与构建与运行） |
| `brand/` | 要换网站图标或分享卡片图时 | 图标与分享图的源页面（两个 HTML）+ 把 PNG 包成 ico 的小脚本 |

---

## migrate.ts — 建库

```bash
npm run migrate                                                   # 只扫当前 data/ 建索引
npm run migrate -- --from <旧站data目录> --knowledge-subject falv   # 从旧站导入
npm run migrate -- --admin <姓名> --password <密码>                 # 建第一个超管
```

**幂等**，可以反复执行；重复运行只会补缺，不会重复插入、不会覆盖已有记录（唯一的例外是第 5 步的旧站发布记录：同一条以 `releases.json` 为准覆盖）。

内部按六步顺序执行（对应文件里的六个「第 N 步」注释）：

| 步骤 | 做什么 | 细节 |
|---|---|---|
| 1 | 建表 + 种子科目 | 调 `server/utils/db.ts` 的 `initSchema()`，与线上运行时共用同一份建表语句（给老库补列也在这一步）。**种子科目只在 `subjects` 表为空时灌**；表不空时只给老库补「关键字 / 简介」两列，不新增行（管理员删掉的科目不会再回来） |
| 2 | （仅 `--from`）从旧站复制文件 | 题库 JSON → `data/quiz`、`data/recite`；知识点 PDF → `data/knowledge/` 根目录。已存在的跳过 |
| 3 | 知识点入索引 | 把 `data/knowledge/` **根目录**下的 PDF 归位到 `data/knowledge/{科目}/` 并写入 `knowledge_items`；导入旧站 `knowledge/feishu-links.json` 里的链接。另外会扫一遍 `data/knowledge/{科目}/` 各科目目录，**已经在科目目录下但还没入索引的 PDF**（整目录拷贝来的数据）按目录名（= 科目码）补进索引，按 `file_path` 查重 |
| 4 | 扫 `data/` 灌题库索引 | 调 `server/utils/sync.ts` 的 `syncIndexFromDataDir(…, false)`：只增改、不删除 |
| 5 | （`data/release/releases.json` 存在时）导入旧站发布记录 | 把旧站版本发布中心的记录写进 `releases` 表，连同旧站的 APP 版本号（`app_version_code`）与热更新包（`ota_*`）。安装包要在 `data/release/apk/`、热更新包要在 `data/release/ota/`（旧站是 `apks/`）：缺安装包的整条跳过，缺热更新包的按「没有热更新包」导入，都会打印提示。`platform` 为纯网页版本的记录不导（旧站的网页版本号与新站无关） |
| 6 | （仅 `--admin`）建首个超管 | 只在 `admins` 表为空时生效 |

**第 3 步的科目怎么定**：先按文件名 / 链接标题的前缀匹配科目的识别关键字（`server/utils/subjects.ts` 的 `matchSubjectByFileName(fileName, db)`，**关键字从 `subjects` 表读**，后台改了科目这里跟着变）；判不出的用 `--knowledge-subject` 指定的科目兜底；两者都没有就跳过并打印提示。

**第 3 步遇到重名文件**：目标位置已有同名 PDF 时，大小一致视为同一份（删掉根目录副本），大小不同则把根目录那份改名成 `.dup` 保留，交给人判断。

**链接去重**：按「科目 + 标题」判断，已存在的不再添加——所以在新站后台改过链接地址后，再跑脚本不会把它改回旧站的地址。

**注意**：`migrate.ts` 里写入知识点走的是 `server/utils/knowledge.ts` 的 `createKnowledge()`，它内部用的是全局单例连接 `getDb()`（路径取自当前工作目录），所以**必须在项目根目录运行**（`npm run migrate` 即可）。

---

## gen-design-css.mjs — 从设计稿生成样式

```bash
node scripts/gen-design-css.mjs
```

**输入**（路径写死在脚本顶部，相对项目根目录的上一级）：

- PC 稿：`../设计稿/003-PC/003-水墨竹简/index.html`
- 移动稿：`../设计稿/004-移动端/004-水墨竹简-移动端/index.html`

**输出**（都是生成物，**不要手改**，改了下次生成就没了）：

- `app/assets/css/design.css`
- `app/components/global/IconSprite.vue`

**design.css 的结构**：

1. 基础部分 = PC 稿内联 `<style>` 原样（PC 稿自带 `@media (max-width:767px)` 等窄屏规则）；
2. 末尾一个 `@media (max-width:768px)` 块 = 移动稿里与 PC 同选择器但内容不同的规则、移动稿独有的规则，以及移动稿自己的窄屏块——让手机完全按移动稿来；
3. 剔除设计稿的演示专用规则（脚本里的 `DROP` 正则）：`[hidden]`、`.page`、`.doc-*`、`.md-body`、`body[data-snap]`。

**改动须知**：

- 首页两屏各自的满屏高度靠 `.snap-*` 撑着，是正式样式，**不能**加进 `DROP`，否则首页首屏高度会塌（两屏之间的滚动吸附已在 `app.css` 末尾关掉，但高度规则还要用）。
- 生成文件顶部的注释里不能出现「星号紧跟斜杠」的写法，否则注释提前闭合，会吞掉紧随其后的 `:root` 规则，全站的 `--gap` 失效（间距全乱）。
- 两稿本身对不上的地方（例如 PC 稿只写了样式没画结构），不要改生成物，在 `app/assets/css/app.css` 里补，并在注释里写明原因。

---

## check-webmcp.ts — WebMCP 自检

```bash
# 先在项目根目录启动站点，再在项目根目录执行
npm run check:webmcp                                     # 默认连 http://localhost:3111，用本地开发超管 admin / admin123 登录
BASE_URL=http://127.0.0.1:3000 ZJ_ADMIN=xxx ZJ_PASSWORD=yyy npm run check:webmcp
```

对着**正在运行的站点**验证五个环节，任何一项失败退出码为 1，适合改完 WebMCP 就跑一遍：

| 环节 | 验什么 |
|---|---|
| ① 工具定义 | 名字合法且唯一、说明非空、schema 自洽（必填参数都在 properties 里）、身份与接口齐全 |
| ② 说明书 | `public/.well-known/webmcp.md` 里每个工具都出现，「工具一览」列出的与定义一一对应 |
| ③ 挂载 / 卸载 | 用一个**假的 `document.modelContext`** 跑真实的挂载函数：没记住密钥只有公开工具 → 记住普通管理员的密钥多出管理工具 → 记住超管的密钥再多两个 → 密钥失效立即注销 → 被服务器拒绝的密钥在调用时自动忘掉 |
| ④ 接口绑定 | 先验「没记住密钥时管理工具在入口就被拦下」，再把一把临时读写密钥注入给工具，逐个真调（另验凭密钥做的操作在审计里记为「某某的AI助手」）；写操作只落在临时数据上（一份临时题库、一条临时链接、一个临时 PDF），结束前删干净；每个工具的缺参分支都应返回 `INVALID_ARGUMENT` |
| ⑤ 密钥与清单 | 临时生成两把 AI 密钥（现在生成的都是读写，没有只读密钥）验证 Bearer 鉴权：密钥不能再造密钥 → 401、用密钥删别的密钥 → 401、用登录会话删除 → 200、删掉后的密钥 → 401，结束即删；`/.well-known` 三个地址可达且清单与定义一致 |

**它会在站点上留下什么**：审计日志里多出本次登录与那几笔临时写操作的记录（`login` / `upload_bank` / `edit_bank` / `delete_bank` / `add_link` / `edit_link` / `delete_link` / `upload_pdf` / `delete_pdf` / `create_key`）；临时数据本身都会清掉。生产环境不要跑。

**怎么在 Node 里跑浏览器的挂载函数**：脚本先 `import('vue')`，再把假的 `window` / `document` 装到全局，最后才 `import` 挂载函数——顺序不能换：Vue 的运行时在加载那一刻探测 `document`，`@vueuse/core` 在加载那一刻读 `window.document`。工具里的相对路径请求由脚本包了一层 `fetch`，统一打到目标站点并带上登录 cookie。

**局限**：它验的是挂载函数本身。真实构建产物里「后台页挂载 → 离开注销」的整条链路需要在浏览器里实测（2026-12-28 已用内置浏览器验证过）；公开工具在根组件挂载时注册，浏览器没有「页面脚本运行前注入」的能力，所以只能靠这个脚本验。

---

## check-seo.ts — SEO 自检

```bash
# 先在项目根目录启动站点，再在项目根目录执行
npm run check:seo                        # 默认连 http://localhost:3111
BASE_URL=http://127.0.0.1:3000 npm run check:seo
```

对着**正在运行的站点**，用 `Accept: text/html` 抓每个公开页面服务端渲染出的 HTML（搜索引擎看到的原始内容，不执行 JS），核对六个环节，任何一项失败退出码为 1。只读、不登录、不写任何数据，生产环境也可以跑。

| 环节 | 验什么 |
|---|---|
| ① robots.txt | 可访问、屏蔽了 `/api/`、声明了站点地图地址（脚本从这个地址里读出站点域名，后面都用它核对） |
| ② 站点地图 | `/sitemap.xml` 包含首页、学习页、发布页和全部有内容的科目页（科目来自 `GET /api/subjects`），不含 `/admin` 与 `/local`，地址都是站点域名下的绝对地址、没有重复 |
| ③ 公开页面 | 逐页核对：标题非空且不超过 32 个字、不与别的页面重复；描述 20～160 个字；`canonical` = 站点地址 + 路径；`og:title` / `og:description` / `og:url` / `og:image` / `twitter:card` 齐全；`robots` 为 index；`<html lang="zh-CN">`；恰好一个 h1（首页是 PC / 手机两套 DOM，允许两个文字相同的 h1）；JSON-LD 恰好一段且含 `WebSite` + `WebPage`（首页之外还有 `BreadcrumbList`）、`WebPage.url` 与 canonical 一致；指向 `/admin` 的链接都带 `nofollow` |
| ④ 不收录的页面 | 本地题库两页、404 页：`<meta name="robots">` 含 noindex，响应头带 `X-Robots-Tag`；后台页是 CSR（`ssr:false`，服务端 HTML 里没有页面级 meta），只核对响应头（登录页 + 未登录访问 `/admin` 的应用壳）；所有 `/api/**` 响应也带 `X-Robots-Tag`；404 页是自定义的中文页 |
| ⑤ 旧地址 301 | `/quiz`、`/recite`、`/knowledge` → 对应的学习页；`/admin/dashboard` → `/admin` |
| ⑥ 分享图与图标 | `/og-image.jpg` 是 1200×630；`/favicon-96.png` 96×96、`/apple-touch-icon.png` 180×180、`/favicon.ico` 里是 48×48；首页 `<head>` 里声明了图标 |
| ⑦ 图片缓存（7 天） | `public/` 下的全部图片与图标（`/img/**`、favicon 四件、og-image）响应头带 `Cache-Control: max-age=604800`。题图接口 `/api/media/**` 的缓存头在 handler 里，脚本不造测试文件、核对不到它 |

**它验不到的**：搜索引擎实际执行 JS 之后看到的内容（比如学习页切到「背诵」模式后的标题）、结构化数据能否拿到富媒体结果（要上线后用 Google 的「富媒体搜索结果测试」和 Schema.org 验证器看真实网址）、Core Web Vitals（用 Lighthouse / PageSpeed Insights 测）。2026-12-28 用 Lighthouse 12 对首页、学习页、答题页、背诵页、知识点页、发布页跑 SEO 类别，手机模拟全部 100 分，首页桌面版也是 100。

---

## preview-app.cjs — App 构建的本地预览

```bash
npm run build:app
npm run preview:app                 # 默认 http://127.0.0.1:3222；npm run preview:app -- 3223 换端口
```

把 `.output/public`（App 构建产物）当静态站点托管，找不到的路径回退到 `index.html`——模拟 Capacitor 的 WebView 本地服务器，**不装手机就能在电脑浏览器里验 App 的页面**。配合一个网站服务一起用（完整流程见根 README「不装手机，先在电脑上验 App」）：在 App 的「服务器」页填网站服务的地址和 `NUXT_APP_KEY`，就能走通「添加服务器 → 导入题库 → 答题」。

- **接口请求是真实跨域**（预览在 3222，网站在别的端口），所以能验到 `server/middleware/app-key.ts`。预览服务故意**不代理 `/api`**：代理了就成同源了，测不到跨域这条路。
- **存储层会降级**：预览里检测不到原生壳，`app/utils/app-storage.ts` 自动改用 localStorage 模拟（前缀 `zhujian.appfs:`）。逻辑一致，但仍是 5MB 配额，别在预览里导很大的题库。
- **验不到的**只有依赖原生壳的那几样：文件落盘、图片显示、状态栏 / 启动屏、系统浏览器、返回键——那些得上真机。

---

## make-app-icons.py — App 图标与启动画面

```bash
# 在仓库根目录执行；只在本机画图，不需要启动站点
uv run --no-project --with pillow python scripts/make-app-icons.py
```

生成 Android App 的全套启动器图标与启动画面，**全部覆盖写到 `android/app/src/main/res/`**（都是生成物，**不要手改**，改了下次生成就没了）。风格沿用 uni-app 版 App 的图标——纸色渐变底 + 朱红圆角方印 + 白色楷体字，那一版印的是「简」，2026-12-30 用户要求换成「竹」、其余保持差不多；颜色和比例都是从旧版 192×192 图上量出来的。

桌面版（`src-tauri/`）的图标源图也由它画：加 `--desktop-only` 只输出一张 1024×1024 的 `src-tauri/app-icon.png`（纸底方印，与传统图标同一布局），不碰 Android 资源；再 `npx tauri icon src-tauri/app-icon.png` 生成 `src-tauri/icons/` 全套（ico / 各尺寸 png）。

| 产物 | 位置（都在 `android/app/src/main/res/` 下） | 规格 |
|---|---|---|
| 传统图标 | `mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png` | 48dp；纸色渐变铺满，印章占 72% |
| 圆形图标 | 同上五个目录里的 `ic_launcher_round.png` | 同尺寸；圆形纸底，印章占 60%，四角落在圆内 |
| 自适应图标前景层 | 同上五个目录里的 `ic_launcher_foreground.png` | 108dp 画布、透明底；印章边长 52dp = 系统保留的 72dp 可见区的 72%，圆角 24%——圆形 / 圆角方形遮罩下都不被裁 |
| 启动画面 | `drawable-land-{密度}/splash.png` 与 `drawable-port-{密度}/splash.png`（横竖屏各五个密度）+ `drawable/splash.png` | 纸色渐变铺满 + 居中印章（短边的 30%）；不分横竖屏的那份是横屏尺寸 |
| 自适应图标背景色 | `values/ic_launcher_background.xml` | 纯色 `#F3EBDC`（纸色渐变的中间色），前景层的透明处露出它 |

- **为什么是 Python**（这里的其它脚本是 Node）：要画图，用 Pillow 最省事，而且旧版 uni-app 的图标也是这么生成的。它只在换图标时手动跑，**不参与构建和运行**。
- **只用 uv**：`--with pillow` 让 Pillow 临时装进 uv 的缓存，不碰全局环境（仓库里不需要放 Python 依赖清单）。
- **改字 / 改色**：只动脚本顶部「参数」一节（字与字体、颜色、印章占比、圆角比例、启动画面占比），重跑一遍就全覆盖。字体是 Windows 自带的华文楷体 `C:\Windows\Fonts\STKAITI.TTF`（与旧版同一款），**路径只在这台机器上有效**，换机器要先改。
- **先按 4 倍画再缩小**：圆角和笔画边缘才平滑。
- `cap add android` 留下的两个默认矢量资源（`drawable/ic_launcher_background.xml`、`drawable-v24/ic_launcher_foreground.xml`）已删除——没有被引用。`mipmap-anydpi-v26/ic_launcher.xml` 与 `ic_launcher_round.xml` 不用改，它们本来就引用 `@mipmap/ic_launcher_foreground` + `@color/ic_launcher_background`。

---

## brand/ — 图标与分享图的源文件

项目里没有图像库，网站图标和分享卡片图是用**浏览器截图**生成的；这里留着重做时要用的三个文件：

| 文件 | 用途 |
|---|---|
| `icons.html` | 把「竹」印章按 48 / 96 / 180 像素摆在固定坐标上（另附 16 / 32 像素在浅色、深色栏上的预览）。用浏览器打开后按坐标裁出 PNG：48×48 → 包进 ico，96×96 → `public/favicon-96.png`，180×180 → `public/apple-touch-icon.png` |
| `og-image.html` | 1200×630 的分享卡片图版面（印章 + 站名 + 标语 + 四个科目 + 装裱竹条照片）。视口设成 1200×630 截图，再转成 JPG（约 140 KB）覆盖 `public/og-image.jpg` |
| `make-ico.cjs` | `node scripts/brand/make-ico.cjs <48×48 的 png> [输出路径]`：把 PNG 包进 ico 容器（ico 允许直接内嵌 PNG），默认写到 `public/favicon.ico` |

两个 HTML 里的 `/img/…` 是按站点根目录写的，所以要以 `public/` 为根目录起一个静态服务再打开（开发服务器 `npm run dev` 就行：把文件临时拷到 `public/` 下，做完删掉）。矢量图标 `public/favicon.svg` 是手写的，不经过这里。
