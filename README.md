# 竹简学习台 2.0（quiz-v2）

quiz 站重构：水墨竹简主题 + 科目中间页 + SQLite 索引 + 本地题库 + WebMCP。Nuxt 4 全栈项目，PC 与移动端共用一套路由与接口，组件按断点双形态。

本分支（`main-exe`，基于 `main-app`）在网站之外多了两种 **App 形态**：用 Capacitor 把同一套前端打成 Android App，本地为主、远程为辅——题库存本机、按科目管理（不受浏览器 5MB 限制），从用户添加的服务器 / 本地文件 / 粘贴的 JSON 导入，首页公告聚合所有服务器的。详见下面 [App 形态（Capacitor）](#app-形态capacitor)。**再用 Tauri 把同一份 App 构建产物打成 Windows 桌面版（exe）**，功能与 App 版一致，详见 [桌面版形态（Tauri，Windows exe）](#桌面版形态tauriwindows-exe)。网站构建不受影响（`npm run build` 产物与 `main` 分支一致）。

## 从哪开始看

- **出 bug 了** → 先看 [`MAP.md`](MAP.md)（项目地图：按现象找该去的文件），再看那个目录自己的 README
- **想看某个文件是干什么的** → [`../quiz-v2-目录树.md`](../quiz-v2-目录树.md)（结构真源，每个文件一行职责）
- **想让 AI 代理操作这个站点** → [`public/.well-known/webmcp.md`](public/.well-known/webmcp.md)（WebMCP 使用指南）与 [shared/README.md](shared/README.md)（工具定义）
- **想看设计长什么样** → `../设计稿/003-PC/003-水墨竹简/`（PC）与 `../设计稿/004-移动端/004-水墨竹简-移动端/`（移动端）
- **旧站**（题库数据来源）→ `D:\27960\Desktop\pages`

各目录的 README（最多三层）：

```text
MAP.md                      项目地图（指大概位置）
README.md                   本文件
app/README.md               前端总览 + middleware / plugins / utils / app.vue
app/pages/README.md         10 个页面 = 全部路由（8 个网站的 + 2 个仅 App 的）
app/components/README.md    30 个组件（28 个网站的 + 2 个仅 App 的）
app/composables/README.md   15 个可组合函数（页面逻辑）
app/layouts/README.md       2 个布局
app/assets/README.md        4 个样式文件
server/README.md            接口分层与约定 + middleware（跨域密钥）+ routes/
server/api/README.md        42 个接口清单（方法 / 网址 / 权限 / 审计）+ AI 密钥
server/utils/README.md      12 个数据层文件
shared/README.md            前后端共用：WebMCP 工具定义 + 题库校验器 + 题库格式示例（samples/）
scripts/README.md           建库脚本 + 样式生成脚本 + 自检脚本 + App 预览脚本
data/README.md              运行时数据 + 题库 JSON 格式
public/README.md            静态资源 + guofeng.js 说明 + .well-known 说明书
```

## 常用命令

```bash
npm install                                  # 安装依赖
npm run migrate                              # 建库：建表（给老库补列）+ 种子科目（只在科目表为空时灌）+ 扫 data/ 灌索引 + 导入旧站发布记录（幂等）
npm run migrate -- --from <旧站data目录> --knowledge-subject falv   # 从旧站导入题库 JSON / 知识点 PDF / 飞书链接
npm run migrate -- --admin <姓名> --password <密码>   # 创建第一个超管（仅无管理员时生效）
npm run dev                                  # 开发服务器（默认 http://localhost:3000）
node scripts/gen-design-css.mjs              # 设计稿改了之后重新生成 design.css 与图标组件
npm run check:webmcp                         # WebMCP 自检（站点要先启动；会在审计里留测试记录，别在生产跑）
npm run check:seo                            # SEO 自检（站点要先启动；只读，生产也能跑）：robots / 站点地图 / 逐页标题描述 canonical 分享卡片 / 不收录页面 / 301 / 图标
npm run build                                # 生产构建 → .output/
npm run build:app                            # App 构建（纯 SPA）→ .output/public/，出 APK 的第一步，完整流程见下面「App 形态」
uv run --no-project --with pillow python scripts/make-app-icons.py   # 换 App 图标 / 启动画面时重新生成（改字改色先动脚本顶部参数）
npm run preview:app -- [port]                # 在电脑浏览器里预览 App 构建（默认 3222），不装手机就能验 App 页面
npm run cap:sync                             # 把 App 构建产物同步进 android/ 工程（改了原生插件或 capacitor.config.ts 也要跑）
npm run build:exe:portable                   # 出 Windows 免安装 exe（单个文件，双击即用）→ src-tauri/target/release/zhujian.exe
npm run build:exe                            # 出 Windows 安装包（NSIS 向导，装到当前用户）→ src-tauri/target/release/bundle/nsis/
npx tauri icon src-tauri/app-icon.png        # 换桌面版图标时重新生成全套（源图由 make-app-icons.py --desktop-only 画）
```

## App 形态（Capacitor）

同一套代码打出两种东西：**网站**（`npm run build`，服务端渲染，部署在服务器上）和 **Android App**（`npm run build:app`，纯单页应用，用 [Capacitor](https://capacitorjs.com/) 装进 WebView）。App 的定位是**本地为主、远程为辅**：题库全部存在手机上、按科目管理（不再受浏览器 5MB 配额限制，想放几套放几套，平时离线就能刷），需要新题库时从用户自己添加的服务器整科下载，或选本地文件、粘贴 JSON 导入；服务器的角色变成「题库来源 + 公告来源」。

### 两种构建怎么区分

`nuxt.config.ts` 顶部读环境变量：`const IS_APP_BUILD = process.env.BUILD_TARGET === 'app'`，`build:app` 脚本靠 `cross-env` 注入这个变量。它带来这些差异：

| | 网站 | App |
|---|---|---|
| 渲染方式 | 服务端渲染 + 预渲染 `/hub` | `ssr: false`，纯客户端 |
| Nuxt 模块 | `@nuxtjs/sitemap` | 不装（没有站点地图、规范链接这些概念） |
| 产物 | `.output/`（服务端 + 客户端） | `.output/public/`（只有静态文件，即 `capacitor.config.ts` 的 `webDir`） |

代码里用**构建期常量 `__APP_BUILD__`** 区分（`vite.define` 注入，类型声明在 `app/types/app-build.d.ts`）：条件不成立的分支在构建时直接被消掉，所以 App 专属代码不会进网站产物，反过来也一样。**用它之前要知道的几条**（都是踩出来的）：

1. **模板里不能直接写 `__APP_BUILD__`**——Vue 会把它编译成 `_ctx.__APP_BUILD__`，取不到值。要在 `<script setup>` 里先接一下：`const isApp = __APP_BUILD__`，模板里用 `isApp`。
2. **App 专属页面不要放进共用页面，整页交给 `pages:extend` 摘**（见下面「两种构建互斥的路由」），网站产物里连它的代码都没有，不再需要异步组件。如果以后要在**共用页面**（如 `/hub`）里挂 App 专属组件，用 `const X = __APP_BUILD__ ? defineAsyncComponent(() => import('~/components/app/X.vue')) : null`，**条件里直接写 `__APP_BUILD__`**——打包器只折叠「字面量 ? A : B」，写成 `isApp ? …` 的话动态 `import` 消不掉，网站产物里会留下这个组件的惰性 chunk（2026-12-30 实测踩到）。模板里的 `v-if="isApp"` 倒是没这个问题。
3. **App 专属的共享状态用模块级 `ref`**，不要用 `useState`：App 没有服务端渲染，而 `useState` 只能在 setup / 生命周期里调，在事件处理器、普通异步函数里会报「缺 Nuxt 上下文」。
4. **App 构建里没有 `useSiteConfig()`**（它是 sitemap 模块提供的）。调了就抛「is not defined」，整个页面渲染失败——第一个 APK 打开只有纸没有内容的真因就是它（`usePageSeo` 现已在 App 下只设标题就返回）。
5. **Capacitor 原生插件一律动态 `import()`**，并且整段逻辑包在 `__APP_BUILD__` 里（见 `app/plugins/app-init.client.ts`）。

### App 里有什么、和网站差在哪

| 项目 | 网站 | App |
|---|---|---|
| 页头 / 底部导航 | 首页 · 学习 · 发布 · 后台 | 首页 · 学习 · 题库 · 服务器 |
| 手机底部导航与页脚的最后一项 | **GitHub**（外链，新开页） | **GitHub**（外链，App 里交给系统浏览器）。两端都是 5 项，2026-12-30 用户要求加的；地址只在 `app/utils/site-links.ts` 的 `REPO_URL` 定义一次 |
| 学习页 `/hub` | 答题 / 背诵 / 知识点三个 Tab + 浏览器本地题库卡 | 答题 / 背诵两个 Tab（不放任何题库入口，导入只在「题库」页） |
| 题库从哪来 | 服务器题库在线读；浏览器本地题库答题 / 背诵各一份 | **本机题库库**（按科目管理，不限份数），从服务器 / 本地文件 / 粘贴的 JSON 导入，离线可用 |
| 首页公告 | 本站的 `/api/notices` | **所有已添加服务器的公告合在一起**，每条带来源标签 |
| 首页 PC hero 的第二个按钮 | **GitHub**（2026-12-30 用户要求把「进入后台」换掉；后台入口仍在「更多」的「管理后台」、页头导航、页脚与底部导航里） | 题库管理（`/app/banks`） |
| 发布页 | 本站的 `/api/releases` | **没有**（2026-12-30 用户定）：页脚与首页「更多」里的入口直接指向 GitHub 仓库 `https://github.com/Ozif/quiz-v2`（`app/utils/site-links.ts` 的 `REPO_URL`，仓库之后要开源） |
| 题库管理 | 后台「题库」页签（管服务器上的题库） | `/app/banks`：两级——先列科目，点进去才看该科目的题库（答题 / 背诵的 Tab 在点进去之后） |
| 服务器 | — | `/app/servers`：添加多台（地址 + App 密钥）、测试连接 |
| 知识点、管理后台、WebMCP、浏览器本地题库、热更新 | 有 | **没有**（2026-12-30 用户定） |

**两种构建互斥的路由**，不用手动防守卫：

- App 构建里（`nuxt.config.ts` 的 `routeRules`）：`/knowledge` 与 `/knowledge/**` 转 `/hub`；`/admin` 与 `/admin/**` 转 `/`；`/quiz/local` 转 `/hub?mode=quiz`；`/recite/local` 转 `/hub?mode=recite`；`/release` 转 `/`。
- 两种构建各自不带对方专属的页面：`nuxt.config.ts` 的 `pages:extend` 钩子把路由表里**网站构建的 `/app/*`**、**App 构建的 `/release`** 摘掉（页面文件不进产物，它们依赖的 Capacitor 插件也不会被带进网站的部署包），访问这些地址由 `routeRules` 302 转走。页面顶部的 `navigateTo('/', 302)` 只是双保险。

**PC 样式在 App 里保留**：平板横屏时就是网站 PC 的布局（页头横向导航、答题页左侧栏、题库管理页三列并排的科目卡），手机竖屏是移动布局，断点同样是 768px。

### 题库管理页怎么用（`/app/banks`）

2026-12-30 用户定的结构，**两级、没有「全部题库」**：

1. **第一级：科目卡**（不区分答题 / 背诵，没有 Tab）。每科一张卡：印章、科目名、「答题 N 套 · 背诵 M 套 · K 题」（哪类没有就不写；一套都没有写「还没有题库」并变淡）、一句简介，底部「编辑 / 删除」。**删除科目会连带删掉它下面的全部题库**（确认框里写明几套、几题、不可恢复——用户定：有题库也允许直接删，一个个删太麻烦）。点卡片主体进入第二级。工具栏只有「导入题库」「新建科目」；新建成功后直接进入这个科目。
2. **第二级：该科目的题库**。「‹ 所有科目」返回；头部是印章 + 科目名 + 简介 +「编辑科目」；下面是**答题 / 背诵的 Tab**（和学习页同一个 `ModeTabs` 组件，只在这一级出现），列表只列当前类型的题库：标题、题数、来源（服务器名 / 本地文件名 / 粘贴导入）、导入时间，操作「打开 / 移动到… / 删除」。
3. **导入弹窗**跟着当前状态：默认类型 = 题库级的 Tab，「放到哪个科目」默认 = 正在看的那一科（`initial-mode` / `initial-subject` 两个 prop）。

### 本机存了什么

| 位置 | 内容 |
|---|---|
| App 私有目录 `banks/index.json` | **索引**：科目列表 + 每套题库的元信息（标题 / 所属科目 / 类型 / 题数 / 来源服务器 / 来源文件名）。JSON 里的键名仍是 `folders`（历史上叫过文件夹），界面上只有「科目」 |
| App 私有目录 `banks/<题库id>` | 题库正文（与服务器题库 JSON 同结构；图片路径已换成可离线显示的本机地址） |
| App 私有目录 `banks/<题库id>-assets/` | 这套题库的图片（没有图片的题库没有这个目录） |
| WebView 的 localStorage `zhujian.app.servers` | 服务器列表（名称 / 地址 / 密钥，**密钥是明文**，只存在这台设备上） |
| localStorage `zhujian.serverProgress.*`、`zhujian.lastBank.*` | 作答进度、上次打开的题库（与网站同一套键，按题库 id 分桶） |

几条约定（逻辑都在 `app/composables/useAppLibrary.ts`）：

- **科目是逻辑分组**（2026-12-30 用户定：界面上叫「科目」，不叫文件夹），只记在索引里：换科目不挪大文件，也没有中文文件名 / 非法字符的问题。每个科目有名称 / 印章字 / 一句话简介；没有默认的「未分类」科目（旧数据里留下的会保留成一个普通科目，可以编辑或改名）。科目 id 就是学习页科目页的路由参数（`/quiz/<科目id>`）。
- **导入有三种来源**（弹窗菜单栏三选一，`app/components/app/ImportBanksModal.vue`）：
  - **从服务器**：先选类型（答题 / 背诵），列服务器的科目。点「整科下载」= 本机建同名科目（已有同名就用它）并把该科当前类型下的所有题库下载进去；点进科目则勾选题库，再选「放到哪个科目」（可选现有科目，也可当场新建）。
  - **本地文件**：选一个或多个题库 JSON（可分几次选，后选的追加），格式与网站「本地题库」相同；结构不对的文件不能勾选并逐条报错。
  - **粘贴 JSON**：贴文本 →「解析检查」→ 勾选导入。「查看示例格式」给的是 `shared/samples/` 里的旧站「示例题库」（2026-12-30 用户要求）：答题版 4 道题（单选 / 多选 / 填空 / 简答，带图片路径、代码、LaTeX），背诵版 3 道；跟着弹窗里的「题库类型」切换，与网站「本地题库」弹窗用的是同一份，原样贴回去就能通过校验。
  - 本地文件与粘贴这两种在本机用 `shared/utils/bank-validate.ts` 校验（就是网站上传用的那一份），**不需要服务器**。
- **重复导入**：服务器题库按「服务器 + 题库 id」识别，本地的按「同科目 + 同类型 + 同标题」识别；重复导入 = 覆盖更新，沿用原来的本机 id，**作答进度保留**。单套失败不影响其它套，结束后给成功 / 失败清单。
- **图片本地化**：题库里的站内图片逐张下载到 `-assets/`；第三方图床的完整 `http(s)://` 地址原样保留（看图仍需联网）。
- **删除题库 / 删除科目**：都是「先把索引改掉并写回本机、写成功了再删文件」。删除题库 = 正文 + 图片目录 + 索引项 + 作答进度一起清；删除科目 = 连带它下面的全部题库一起清。确认框里都写明了会删几套、不可恢复。**删除服务器**只移除那一项，从它导入的题库留在本机。
- **写盘失败就回滚**（2026-12-30 真机踩坑后定的）：所有改索引的操作都走 `useAppLibrary` 里的 `commit()`——先在内存里换上新索引、写盘，写失败就把内存恢复成改之前的样子并返回 `Error`。所以界面上看到的永远等于磁盘上的，不会出现「报错了但科目 / 题库却显示出来了」。文件一律「索引写成功之后才删」，不会留下索引没了、文件还在的半截状态。
- **存储不需要任何权限**：题库写在 `Directory.Data`（App 自己的文件目录，卸载即删），只有写到公共目录（`Directory.Documents` / `ExternalStorage`）才要申请存储权限，这里不用它们。
- **卸载 App = 全部清空**（App 私有目录随卸载删除，没有任何上传 / 同步）。

### 服务器端要配什么

App 是跨域调接口的（页面在 `https://localhost`，接口在服务器），所以服务器加了一道**跨域密钥**：环境变量 **`NUXT_APP_KEY`**，全局一个，不建表、不做管理页（2026-12-30 用户定）。校验在 `server/middleware/app-key.ts`，这是网站侧的代码改动（**2026-12-30 已同步到 `main` 分支的工作区**，和题库校验器搬到 `shared/` 一起；线上要部署了 `main` 的这一版、并在 pm2 里配好密钥，App 才连得上），规则：

| 请求 | 结果 |
|---|---|
| 不是 `/api/` 开头（页面、静态资源） | 不干涉 |
| 没带 `Origin`（curl、服务端脚本） | 放行 |
| `Origin` 与站点同源（网页自己调自己的接口） | **放行，不要密钥** |
| 跨域预检 `OPTIONS` | 回 CORS 头，204 |
| 跨域 + 服务器没配 `NUXT_APP_KEY` | 401「服务器未配置 App 密钥」 |
| 跨域 + 密钥不对或没带 | 401「App 密钥无效」 |
| 跨域 + `Authorization: Bearer <密钥>` 正确 | 放行（响应带 CORS 头） |

```bat
rem 生成一个密钥（随机 32 位），结果放进服务器的环境变量 NUXT_APP_KEY
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

App 端在「服务器」页添加服务器时填**同一个密钥**。不配的后果：网页一切正常，但 App 连不上。**App 上看到的提示分不出「密钥错了」还是「服务器没配」**——两种都是 401，`appFetch` 统一显示「App 密钥无效，请核对密钥或联系管理员」；要分清得看服务器日志（没配密钥时每拒绝一次会打一行 `[app-key] … NUXT_APP_KEY 没有配置`）。`.env.example` 里有同样的说明。密钥是运行时读的（处理函数里的 `useRuntimeConfig().appKey`），**改了只要重启进程，不用重新构建**。

**管理员去哪里拿密钥**（2026-12-30 用户要求）：网页后台「题库管理」页的标题正下方直接显示这把密钥，点一下就复制，所有已登录的管理员都看得到（不必再去翻服务器配置）。接口是 `GET /api/app-key`（`server/api/app-key.get.ts`）：只认登录会话、不接受 AI 的 `sk-` 密钥（与「生成 / 修改密钥」的接口同一口径），响应带 `Cache-Control: no-store`；服务器没配时页面显示「还没有配置」。样式沿用答题页公式的底色（`app.css` 的 `.adm-appkey-value`，与 `design.css` 的 `.qz-math` 同一组值），长密钥在手机上会换行。

关于这把密钥的几条事实（用户 2026-12-30 问过）：**它不是程序生成的，也不会重启就变**——由运维生成一次（线上是服务器 AI 用 `node -e "…randomBytes…"` 生成），放在 pm2 的 `ecosystem.config.cjs` 的 `env` 里由 pm2 注入进程环境；生产进程（`node .output/server/index.mjs`）不会自动读 `.env`，本地开发才用 `.env`（已 git 忽略）。仓库里只有 `nuxt.config.ts` 的空默认值 `appKey: ''` 和 `.env.example` 的变量名，没有任何真实值。**它不进前端产物**：`runtimeConfig` 的顶层键只在服务端可见（不像 `public` / `app` 会打进前端）——实测带着测试密钥启动后抓了 6 个页面的 HTML 和全部静态资源，都没有它。

**部署时要核对的 nginx 配置**：「同源放行」是拿 `Origin` 的 host 和请求自己的 `Host` 头（或反向代理透传的 `X-Forwarded-Host`）比的。nginx 反代到 Node 时要透传 `Host`（`proxy_set_header Host $host`）——不透传的话 Node 看到的 `Host` 就是 `127.0.0.1:3200`，网页版自己的 POST 会被当成跨域而 401。**两种 401 在 App 上看起来是同一句，排查时先看服务器日志。** 2026-12-30 第一次部署时还踩了一个相关的坑：线上 nginx 是旧站时代的写法 `proxy_set_header Host $host:$server_port`，Node 收到 `quiz.ozif.codes:443` 而浏览器的 Origin 不带默认端口，中间件起初用精确比较 → 网页所有写操作 401（线上先改 nginx 止血，代码随即改成比较前规范化：去默认端口、转小写）。所以现在 nginx 两种写法都能工作，不透传 Host 仍然不行。

### 出 APK

**前置环境**（都在本机 F 盘，npm 不会帮你装）：JDK 21、Android SDK（`platforms;android-37`、`build-tools;37.0.0`、`platform-tools`）、Gradle（发行版与依赖缓存）。Capacitor 9 要求 compileSdk / targetSdk **37**、最低 Android 8.0（API 26）、AGP 9.4、Gradle 9.8、JDK 21。

**国内网络**：谷歌官方源（`dl.google.com`）连不上或握手被掐，工程里已经全部换成镜像——SDK 与 Gradle 发行版用腾讯镜像、Maven 仓库用阿里云（`android/build.gradle` 与 `android/gradle/wrapper/gradle-wrapper.properties`），JDK 用清华的 Adoptium 镜像。

```bat
cd /d D:\27960\Desktop\file\作业\复习\V2-APP
npm run build:app
npm run cap:sync
cd android
set JAVA_HOME=F:\APPfile\APPfile\Android\jdk-21.0.13.1+2
set GRADLE_USER_HOME=F:\APPfile\APPfile\Android\gradle-home
gradlew assembleDebug --no-daemon
```

产物在 `android\app\build\outputs\apk\debug\app-debug.apk`，拷到 `release\zhujian-app-<版本号>-debug.apk`（`release/` 不入库）。

- **版本号**两处一起改：`android/app/build.gradle` 的 `versionCode`（整数，每次发版 +1，系统靠它判断新旧）与 `versionName`（给人看的），以及 `package.json` 的 `version`。当前 **`versionCode 202` / `versionName "0.2.2"`**（200 是第一个 Capacitor 包 0.2.0，2026-12-30 13:46；201 是底部导航加 GitHub 的 0.2.1，同日晚；202 是练习模式加本轮题数 / 答题记录 / 答题卡弹窗的 0.2.2，2026-12-31）。最新出好的包：`release\zhujian-app-0.2.2-debug.apk`（2026-12-31，8.81MB，sha256 `762e3dc922c9b9b1a472d2ab6a6b48ca0e2710c131ab63def71e720d649c3dfc`），后台发布页的「APP 版本号」填 **202**。
- 出完包怎么核对：`F:\APPfile\APPfile\Android\SDK\build-tools\37.0.0\aapt.exe dump badging <apk>` 看包名 / versionCode / versionName；`unzip -p <apk> 'assets/public/_nuxt/*.js' | grep -o '<某个新功能的字符串>'` 确认新代码确实打进去了（脚本被压缩成反引号模板字符串，搜 `tab:\`github\`` 这种写法而不是 `tab:"github"`）。
- **包名** `codes.ozif.quiz`（`capacitor.config.ts` 的 `appId`），安装后不可改。
- **图标与启动画面**：纸色底 + 朱红圆角方印 + 白色楷体「竹」，风格沿用 uni-app 版的图标（那一版是「简」字，2026-12-30 用户要求换成「竹」）。全套（传统 / 圆形 / 自适应前景各五个密度、横竖屏启动画面、自适应背景色）由 `scripts/make-app-icons.py` 生成，改字改色只动脚本顶部的参数再重跑：

  ```bat
  uv run --no-project --with pillow python scripts\make-app-icons.py
  ```

  生成的文件在 `android/app/src/main/res/` 下，是入库的（脚本只是方便重新生成）。字体用 Windows 自带的华文楷体，与旧版图标同一款。
- **签名**：现在出的是 **debug 签名**的包，只适合自己装着测。正式分发前要生成自己的 keystore、在 `android/app/build.gradle` 配 `signingConfigs`，再 `gradlew assembleRelease`。**keystore 文件与密码不要提交进仓库**（`android/.gitignore` 里 `*.jks` 那行去掉注释即可启用忽略）。换过 keystore 的包不能覆盖安装，必须先卸载。
- 换了电脑或挪了 SDK 位置，改 `android/local.properties` 的 `sdk.dir`（此文件不入库）。

### 不装手机，先在电脑上验 App

`scripts/preview-app.cjs` 把 `.output/public` 当静态站点托管起来，模拟 Capacitor 的 WebView 本地服务器：

```bat
rem 终端 1：网站服务，带上 App 密钥（App 要跨域连它）
cd /d D:\27960\Desktop\file\作业\复习\V2-APP
set NITRO_HOST=127.0.0.1
set NITRO_PORT=3112
set NODE_ENV=production
set NUXT_APP_KEY=localtestkey123
node .output\server\index.mjs

rem 终端 2：App 预览
cd /d D:\27960\Desktop\file\作业\复习\V2-APP
npm run build:app
npm run preview:app
```

打开 [http://127.0.0.1:3222](http://127.0.0.1:3222)，在「服务器」页添加 `http://127.0.0.1:3112` 与同一个密钥。这个预览里：页面、导航、导入向导、题库管理、公告聚合都是真的；接口请求是**真实跨域**（3222 → 3112），能验到服务端的密钥中间件。**和真机的差别**：存储层检测不到原生壳，自动降级成 localStorage 模拟（`app/utils/app-storage.ts`，前缀 `zhujian.appfs:`），所以预览里仍受 5MB 配额限制，别在里面导很大的题库。预览服务故意不代理 `/api`——代理了就测不到跨域这条路。

**真机上验过的**（2026-12-30 用户第一次装上真机）：APK 能装、能启动，页面渲染 / 入场动效 / 弹窗 / toast 都正常（这说明 `requestIdleCallback` 替换和 `usePageSeo` 那两个白屏修复是有效的）。**还没验的**：原生文件落盘（第一次撞上了「写入本机文件失败」，见下面踩过的坑第 8 条，已修）、`convertFileSrc` 出来的图片能否显示、状态栏随明暗变色、启动屏收起、外链用系统浏览器打开、返回键行为、新图标与启动画面的实际观感。

### 踩过的坑

1. **第一个 APK 打开只有纸张背景，没有任何内容**——两个原因叠在一起：① `usePageSeo` 调了 `useSiteConfig()`，App 构建没有这个函数，页面渲染直接失败（上面第 4 条）；② Nuxt 的 `onNuxtReady` 内部靠 `requestIdleCallback`，Android WebView 启动阶段它常常一直不触发，页面的入场元素就停在隐藏态。修法：`nuxt.config.ts` 的 head 里一段内联脚本把 `requestIdleCallback` 换成 `setTimeout` 版本（**必须排在入口模块之前**，因为 Nuxt 模块加载时就把全局函数取成了常量，晚了替换不上）；另加一个错误面板 `#zj-diag`（页面渲染出错时在左下角显示原因，不用连电脑看日志）和 4 秒后强制入场的保险丝。
2. **不能给 App 单独写一份 `nuxt.config.app.ts`**：`nuxt generate -c 文件` 会被 nitro 当成目录去 `mkdir`，报 `ENOTDIR`。所以是单一配置 + `BUILD_TARGET` 开关。
3. **Gradle 报「project path contains non-ASCII characters」**：项目路径带中文。`android/gradle.properties` 里 `android.overridePathCheck=true` 跳过检查，编译本身不受影响。
4. **「Cannot find a Java installation matching 21」**：`gradle.properties` 里 `org.gradle.java.installations.paths` 指到 JDK 21 的目录（Android Studio 自带的 JBR 版本更高，不满足插件工程的要求）。
5. **npm 默认不跑依赖的安装脚本**：`better-sqlite3` 与 `esbuild` 需要编译原生模块，装不上时 `npm approve-scripts better-sqlite3 esbuild` 再 `npm rebuild`（`package.json` 的 `allowScripts` 已记录）。
6. **导入弹窗第二次打开，服务器科目列表是空的**：原来只在「服务器下拉的值变化」时（`watch(serverId)`）去拉科目，重新打开时服务器还是同一台、值没变，就不会再拉。凡是「打开弹窗要重新取数」的，拉取逻辑要抽成函数，`watch(open)` 里主动调一次（`ImportBanksModal.vue` 的 `loadRemoteSubjects()`）。这种 bug 只在「关掉再打开」时出现，第一遍测试很容易漏掉。
7. **`build:app` 报 EPERM（`better_sqlite3.node` 被占用）**：本地起的网站服务（`node .output/server/index.mjs`）锁住了 `.output` 里的原生模块。要同时开网站服务和改 App，把网站产物拷到别的目录再起服务，别直接在 `.output` 上跑。
8. **真机「新建科目」报「写入本机文件失败」**（2026-12-30 第一次上真机撞到的）：**不是权限问题**——`Directory.Data` 是 App 自己的文件目录，不需要任何存储权限。真因是 `Filesystem.writeFile` 的 `recursive` **默认是 false**（上一版注释里写成「默认 true」是错的），父目录不存在就直接失败（错误码 `OS-PLUG-FILE-0011 Missing parent directory`）；第一次写 `banks/index.json` 时 `banks/` 还不存在。电脑预览走 localStorage、没有目录的概念，所以在预览里永远发现不了。修法：写文件一律带 `recursive: true`。顺带修了两件事：① 错误提示原来是一句写死的「请检查手机存储空间」，真机上又看不了控制台——现在把插件给的原因和错误码拼进提示里；② 原来是「先改内存、再写盘、失败不回滚」，所以写盘失败了科目却显示出来了——现在所有改索引的操作都走 `commit()`，写失败就回滚。**教训**：降级预览验不到原生存储这一层，涉及原生 API 的默认值要查文档，不能凭印象写注释。
9. **跨域密钥中间件第一次上线，网页后台所有写操作 401**（2026-12-30，服务器 AI 实证的 P0）：线上 nginx 是 `proxy_set_header Host $host:$server_port`，Node 收到的 `Host` 是 `quiz.ozif.codes:443`，浏览器的 `Origin` 里却是 `quiz.ozif.codes`（不带默认端口）；中间件用精确字符串比较 → 同源被误判成跨域。GET 不带 `Origin` 所以浏览、做题都正常，只有 POST / PUT / DELETE 挂——很容易误以为是后台登录坏了。止血：线上 nginx 改成 `$host`（只影响这个 vhost）；根治：中间件比较前规范化（`normalizeHost()`：去默认端口、转小写、`X-Forwarded-Host` 取第一个），本地用带端口的 `Host` 头做了修复前 401 / 修复后 200 的对照。**教训**：① 同源判断这种事不要自己写精确比较，先把输入规范化；② 部署前的接口回归只测了「Host 不带端口」这一种写法，**反代的每一种真实写法（带端口、大小写、多级代理）都要进回归用例**；③ 幸好部署提示词里把「网页自己的 POST 不能 401」列成了最要紧的一条验证，上线当场就抓到了。
10. **Vite 的 `?raw` 导入在 Nuxt 的服务端打包（Nitro）里不被识别**（2026-12-30，把示例题库搬进 `shared/samples/` 时踩到）：`import text from 'x.json?raw'` 在客户端构建没问题，`npm run build` 到「Bundling nitro」时报 `Could not load …x.json?raw … ENOENT`——Nitro 用自己的 rollup 再打一遍服务端代码，不认 Vite 的查询串后缀。凡是前后端共用的组件，读 `shared/` 下的 JSON 就用普通 `import`（拿到对象）再 `JSON.stringify(…, null, 2)` 成文本。

## 桌面版形态（Tauri，Windows exe）

本分支（`main-exe`，基于 `main-app`）在网站与 Android App 之外再多一种 **桌面版**：用 [Tauri 2](https://v2.tauri.app/) 把**同一份 App 构建产物**（`.output/public`）装进一个 WebView2 窗口，打成 Windows 可执行文件。功能与 App 版一致——题库按科目存在本机、从服务器 / 本地文件 / 粘贴 JSON 导入、答题记录与答题卡、错题本、服务器管理与公告聚合；和 App 一样没有网站专属的知识点页、管理后台、发布页。

**不新增第三种构建**：桌面版和手机版共用 `npm run build:app` 的产物，运行时按壳自动选实现（判断与文件存储都在 `app/utils/app-storage.ts`，外链在 `app/plugins/app-init.client.ts`）：

| 环境 | 怎么判断 | 题库 / 图片存哪 | 外链怎么打开 |
|---|---|---|---|
| 桌面壳（Tauri） | `isTauriShell()`（官方 `isTauri()`） | `%APPDATA%\codes.ozif.quiz.desktop\`（`@tauri-apps/plugin-fs`） | `@tauri-apps/plugin-opener` 的 `openUrl` |
| 手机原生壳（Capacitor） | `isNativeApp()`（`window.__ZJ_NATIVE__`） | Android `files/`（`@capacitor/filesystem`） | `@capacitor/browser` |
| 普通浏览器（预览 App 构建） | 都不是 | localStorage 模拟 | 浏览器自己 |

三种壳的目录布局完全一样（`banks/index.json`、`banks/<题库id>`、`banks/<题库id>-assets/`），题图地址在桌面版是 Tauri 资源协议（`http://asset.localhost/…`，相当于手机版的 `convertFileSrc`）。服务器列表、答题进度、上次题库这些小数据仍走 localStorage（WebView2 的落在 `%LOCALAPPDATA%\codes.ozif.quiz.desktop\EBWebView\`）。服务端不用改：跨域密钥中间件本来就用 `Access-Control-Allow-Origin: *`，`http://tauri.localhost` 这个来源照样能连。

### 工程结构（`src-tauri/`）

- `Cargo.toml` / `src/main.rs`：Rust 壳，只挂两个插件（fs、opener），**没有任何业务命令**——所有逻辑都在前端，与手机版共用
- `tauri.conf.json`：窗口（1200×800，最小 900×640）、图标、安装包（NSIS，装到当前用户、不要管理员）、`frontendDist` 指向 `../.output/public`、资源协议（题图显示用）
- `capabilities/default.json`：前端能调哪些插件命令——文件只许读写 App 数据目录（`fs:default` + `fs:allow-app-write-recursive`）、外链只许 http / https / mailto / tel（`opener:default`）
- `rust-toolchain.toml`：本工程专用的 Rust 版本（1.101.0）。电脑默认的 stable 是 1.96.1，Tauri 的依赖（`cargo-platform` 0.3.5 起）要求 ≥ 1.97；在这个目录里跑 cargo 时 rustup 自动选它，**不动全局默认版本**
- `app-icon.png`：图标源图（1024，纸底方印「竹」，与手机版同一套脚本生成）；`icons/` 由 `npx tauri icon` 生成（入库）；`target/`（编译产物，几个 GB）与 `gen/schemas/` 不入库

### 出 exe

**前置环境**（本机已齐）：Rust（rustup 管，`src-tauri/rust-toolchain.toml` 会自动下载 1.101.0）、MSVC 生成工具（VS Build Tools 的「使用 C++ 的桌面开发」，本机在 `D:\AppFile\AppFile\VS\Microsoft Visual Studio\18\BuildTools`）、Windows SDK（10.0.26100）、WebView2 运行时（Win11 自带）。打安装包时 Tauri 会自动把 NSIS 下载到 `%LOCALAPPDATA%\tauri\`（首次要能访问 GitHub）。

```bat
cd /d D:\27960\Desktop\file\作业\复习\v2-exe
npm ci
npm run build:exe:portable     rem 免安装：单个 exe，双击即用
npm run build:exe              rem 安装包：NSIS 向导，装到当前用户下（不要管理员）
```

两条命令都会先跑 `npm run build:app`（`tauri.conf.json` 的 `beforeBuildCommand`），再编译 Rust（首次要下载依赖并全量编译，本机实测 2 分 10 秒；之后每次约 1 分钟，因为前端产物变了会重新嵌入）。产物：

- 免安装：`src-tauri\target\release\zhujian.exe` → 拷到 `release\zhujian-exe-<版本号>-portable.exe`
- 安装包：`src-tauri\target\release\bundle\nsis\` 下 → 拷到 `release\zhujian-exe-<版本号>-setup.exe`

- **版本号三处同号**：`package.json`、`android/app/build.gradle`（手机）、`src-tauri/Cargo.toml`（桌面）。当前 **0.2.3**（与手机版 0.2.3 / versionCode 203 同一批代码，都带「加入错题」修复）。最新出好的包（2027-01-02，`release/` 不入库）：免安装 `zhujian-exe-0.2.3-portable.exe`（14,113,280 字节，sha256 `dca9969282a6389090a04e20d6c17c10569ae4cba08cd7c357a3e1dc1ec2cb7d`）、安装包 `zhujian-exe-0.2.3-setup.exe`（5,696,503 字节，sha256 `24a31437eb3c981b715055dde2226a88ca1aa975c8220335726ea2e7f42721b7`，NSIS 打出的原文件名是 `竹简学习台_0.2.3_x64-setup.exe`）。免安装包验过：启动、新建科目落盘、粘贴 JSON 导入、从本地网站服务（3111 + App 密钥）测试连接 / 整科下载 5 套题库落盘、答题 / 显示答案 / 加入错题 / 错题模式 / 答题记录回填、整页跳转前端路由、外链放行；图片链路单独验的（本地数据里没有真正带图的题库）：fs 写入 → `http://asset.localhost/…` 读取 200 `image/png` → `<img>` 能解码，越界路径 403。安装包只核对了版本信息（0.2.2 / 竹简学习台），**没有实际跑安装向导**。
- 可执行文件名叫 `zhujian.exe`（Cargo 包名，故意用 ASCII，省得路径 / 工具链对中文文件名找茬）；窗口标题、开始菜单、安装目录显示的是「竹简学习台」（`productName`）。应用标识 `codes.ozif.quiz.desktop`（安装后不可改）。
- 出完包怎么核对：右键 exe → 属性 → 详细信息，看文件版本 / 产品名称 / 图标。
- **图标换了**：`uv run --no-project --with pillow python scripts\make-app-icons.py --desktop-only` 重新画 `src-tauri\app-icon.png`，再 `npx tauri icon src-tauri\app-icon.png`（会连带生成 `icons\android`、`icons\ios`，桌面版用不到，可删）。
- **没有代码签名**：Windows SmartScreen 第一次运行会提示「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」即可；正式分发前再考虑证书。

### 在电脑上验桌面版

免安装 exe 双击就能开。要看控制台 / 网络：启动前给进程设环境变量 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`，再用 Edge / Chrome 打开 `edge://inspect`（或任何 CDP 客户端连 `http://127.0.0.1:9333`）就能像调试网页一样调试它。数据落在 `%APPDATA%\codes.ozif.quiz.desktop\banks\`，可以直接看文件有没有写出来。

## 本地启动与局域网访问

电脑与手机连**同一个 Wi-Fi**，服务监听 `0.0.0.0`，手机用电脑的局域网 IP 访问。

**开发模式**

```bash
npx nuxt dev --host 0.0.0.0 --port 3111
```

**生产模式**（验收用这个，更接近线上）

```bash
npm run build
```

cmd 里启动：

```bat
cd /d D:\27960\Desktop\file\作业\复习\quiz-v2
set NITRO_HOST=0.0.0.0
set NITRO_PORT=3111
set NODE_ENV=production
node .output\server\index.mjs
```

**必须站在项目根目录启动**：程序按「当前工作目录下的 `data/`」找索引库和文件。`NODE_ENV=production` 别漏：不设的话 vue-router 会把开发模式的警告全打进日志。

各目录的 `README.md` 不会发布到网站上（`nuxt.config.ts` 的 `nitro.ignore` 已把它们排除出构建产物）。

**访问地址**

- 电脑：[http://localhost:3111](http://localhost:3111)
- 手机：`http://<电脑局域网IP>:3111`。查 IP：`ipconfig` → 「无线局域网适配器 WLAN」下的 IPv4 地址（形如 `172.x.x.x` 或 `192.168.x.x`）
- 手机打不开时，按顺序查：① 手机和电脑是不是连的**同一个 Wi-Fi**（最常见的原因）；② Windows 防火墙有没有放行 Node 或 3111 端口；③ 电脑是不是同时连着有线 / 虚拟网卡（IP 要取 Wi-Fi 那张网卡的）

**防火墙按程序路径放行**：Windows 的入站规则匹配的是 `node.exe` 的**完整路径**。用 nvm4w 时，`…\nvm4w\nodejs\node.exe` 只是一个符号链接，真实程序在 `…\nvm\v<版本号>\node.exe`，在防火墙眼里这是两个程序——规则放行的是哪个，就得用哪个启动。本机放行的是真实版本目录，所以验收服务是这样起的（cmd）：

```bat
cd /d D:\27960\Desktop\file\作业\复习\quiz-v2
set NITRO_HOST=0.0.0.0
set NITRO_PORT=3111
set NODE_ENV=production
"D:\AppFile\AppFile\Node\Node\nvm\nvm\v24.18.0\node.exe" .output\server\index.mjs
```

`where node` 看默认路径，`nvm root` 看 nvm 的安装目录。node 升级后版本目录会变，要么改启动路径，要么给新路径补一条放行规则。

**本地开发账号**：`admin / admin123`（仅开发用，上线前必须改）。

## 数据约定（详见 [data/README.md](data/README.md)）

- **题库正文**：`data/quiz|recite/*.json` 是唯一真源，平铺存放，**文件名前缀决定科目**。科目已入库（`subjects` 表），在后台「题库管理 → 科目」里增删改；题库文件名以某科目的「科目名称」或它的识别关键字开头就归这个科目。改了关键字后点「同步索引」才会重新归类（规则在 `server/utils/subjects.ts`，种子只在首次建库时灌）。
- **SQLite 索引**：`data/index.db` 只做列表索引。上传走 API 会实时写索引；**绕过后台直接放文件后，到后台题库页签点「同步索引」**。
- **题库 id**：`{mode}:{科目code}:{文件名}`，如 `quiz:xiandai:线性代数_ch一`。科目码创建后不可改（题库 id 与知识点目录都引用它）；**删除科目是级联的**——连同它名下的题库（含 JSON 文件）、知识点（含 PDF）一起删，不可恢复。
- **知识点**：只支持 PDF 与链接，只提供下载 / 跳转，不做在线查看。PDF 必须在 `data/knowledge/{科目}/` 下（整目录拷来的 PDF，`npm run migrate` 会补进索引）。
- **发布**：一条发布 = 版本号 + 更新日志 + 可选的安装包（apk / exe / 热更新包 wgt）+ 是否含网页版本（`has_web`）。**纯网页版本不带安装包**；发布页左侧面板按「网页版 / Android APK / Windows」各显示自己最新的那条，哪一类没有就不显示那一块。
- **本地题库（浏览器版）**：浏览器 localStorage，答题 / 背诵各一份，永不入库。只在网站里有；**App 用的是另一套「本机题库库」**（按科目管理、不限份数、从服务器 / 本地文件 / 粘贴导入），见上面 [App 形态](#app-形态capacitor) 的「本机存了什么」。
- **App 跨域密钥**：环境变量 `NUXT_APP_KEY`，全局一个。网页同域调接口不要密钥，App（跨域）必须带对。规则表见上面 [App 形态](#app-形态capacitor) 的「服务器端要配什么」。
- **AI 代理怎么用这个站点**：两种方式——① 浏览器里的代理走 WebMCP（`document.modelContext`，19 个工具，公开的全站都有、管理的只在后台页登录后出现）；② 没有浏览器的代理在后台「密钥」页签生成 `sk-…` 密钥，带请求头 `Authorization: Bearer sk-…` 直接调接口（现在生成的密钥都是读写，可读可写）。说明书在 `/.well-known/webmcp.md`，机器可读清单在 `/.well-known/webmcp`。
- **双端同步**：PC 与手机是同一套功能的两副形态，改了一端要同步改另一端。
- **样式**：`design.css` 是生成物，日常改样式写 `app.css`；断点统一 768px。

## 目录速览

```text
app/          前端：pages（10 页，其中 2 页仅 App）· components（30 个，其中 2 个仅 App）· composables（15 个）· layouts · middleware · plugins · assets/css · utils
server/       接口：api/（42 个）· middleware/（App 跨域密钥）· routes/（.well-known 清单）· utils/（12 个数据层文件）
shared/       前后端共用：WebMCP 的 19 个工具定义、题库结构校验器 bank-validate.ts、题库格式示例 samples/
scripts/      migrate.ts（建库）· gen-design-css.mjs（生成样式）· check-webmcp.ts / check-seo.ts（自检）· preview-app.cjs（App 预览）
data/         运行时数据（index.db、题库 JSON、知识点 PDF、安装包、会话密钥）
public/       guofeng.js（设计稿运行时）· img/（背景图 + 图标源）· .well-known/webmcp.md
android/      App 的 Android 工程（Capacitor 生成，出 APK 用）；构建产物与 local.properties 不入库
src-tauri/    桌面版的 Tauri 壳：Cargo.toml / src/main.rs（只挂 fs 与 opener 两个插件）· tauri.conf.json（窗口 / 图标 / 安装包）· capabilities/（权限）· rust-toolchain.toml（专用 Rust 版本）· icons/；target/ 不入库
根目录        nuxt.config.ts（网站 / App 两种构建共用）· capacitor.config.ts（App 打包参数）· .env.example
```

## 上线前待办

- [ ] 改掉本地超管 `admin / admin123`
- [ ] **确认线上域名**：`nuxt.config.ts` 的 `site.url` 现在是 `https://quiz.ozif.codes`（与旧站线上代码一致；之前这里写的是 cozif、带着「待核对」）。规范链接、站点地图、`robots.txt`、分享卡片全都从它取，**域名错了比不配还糟**。如果实际是别的域名：改这里后重新构建，或部署时给进程设 `NUXT_SITE_URL=https://…`（不用重新构建，但预渲染的 `/hub` 里仍是旧域名）。测试 / 预览环境另设 `NUXT_SITE_INDEXABLE=false`，整站不收录
- [ ] **WebMCP 在真实站点上要满足两个条件**：HTTPS（安全上下文）；Chrome / Edge 默认没开，需要注册 Origin Trial 并把令牌加进 `<head>`（`<meta http-equiv="origin-trial" content="…">`，可在 `nuxt.config.ts` 的 `app.head.meta` 里加）。不满足时代码自动空转，站点其它功能不受影响；拿 AI 密钥走 HTTP 的代理不依赖这两条
- [ ] **WebMCP 已改为凭 AI 密钥**（2026-12-28）：浏览器里的管理类工具不再用登录会话。要在哪个浏览器上让 AI 用管理工具，就在那个浏览器登录后台 → 密钥页生成一把密钥 → 点「复制」（明文只显示这一次，同时记到本浏览器）；审计里凭密钥做的操作显示为「某某的AI助手」
- [ ] **AI 密钥上线前确认**：密钥是 Bearer 凭据，泄露等于该管理员的接口权限；确认 nginx 不把 `Authorization` 头写进访问日志，以及站点的 CSP（如果有）不影响代理调用
- [ ] 部署流程：`npm ci` → `npm run migrate`（或 `--from`）→ `npm run build` → 在项目根目录启动；确认 `better-sqlite3` 在服务器上编译正常。**每次更新代码后的流程**：`git pull` → `npm run build`（依赖没变不用 `npm ci`）→ `npm run migrate`（给表补列、导入新数据；幂等）→ 重启进程
- [ ] **服务器上配 `NUXT_APP_KEY`**（App 要连线上服务器之前必须做，2026-12-30 新增）：生成一个随机串放进 pm2 的环境变量，重启进程即生效、不用重新构建。**这一版代码部署之前，线上服务器先别让任何人装 App**——旧代码没有跨域中间件、也不带 CORS 头，App 从 WebView 发出的跨域请求会被浏览器直接拦掉（除非 nginx 另外加过 CORS 头）。验证（在电脑上跑，换成线上域名与密钥）：

  ```bat
  curl -i -H "Origin: https://localhost" https://quiz.ozif.codes/api/subjects
  rem 期望 401「App 密钥无效」
  curl -i -H "Origin: https://localhost" -H "Authorization: Bearer <密钥>" https://quiz.ozif.codes/api/subjects
  rem 期望 200 + JSON；浏览器里打开网站确认不带 Origin 的网页请求一切照常
  ```

  密钥不写进任何文件、不进聊天记录，只放在服务器的环境变量配置里
- [ ] **App 真机验证 + 正式签名**（目前只出了 debug 包，且只在电脑浏览器的降级预览里验过）：装到手机上过一遍——图标与启动画面、导入题库后断网能不能刷、题图能不能显示、明暗切换时状态栏、GitHub 外链用系统浏览器打开、返回键。正式分发前换成自己的 keystore 出 release 包（**keystore 与密码不入库**）
- [ ] **从旧站迁移时，版本发布数据要单独搬**（2026-12-28 线上实际踩到）：新版不读旧站的 `releases.json`，读 `releases` 表。把旧站 `data/release/apks/*` 拷到新站 `data/release/apk/`、`ota/*` 拷到 `data/release/ota/`、`releases.json` 拷到 `data/release/releases.json`，再跑一次 `npm run migrate` 才会导入；只拷文件不跑脚本，发布页是空的、已发布的手机 APP 检查更新拿不到版本号
- [ ] nginx 反代：`/api/knowledge/download` 与 `/api/releases/download` 走流式，确认 `proxy_buffering` 配置；并把 `data/.auth-secret` 与 `data/` 目录纳入备份。**不要让 nginx 吞掉后端的 `X-Robots-Tag` 响应头**（后台、接口、错误页靠它告诉搜索引擎不收录）
- [x] 旧路由 301：`/quiz` → `/hub?mode=quiz` 等（`nuxt.config.ts` 的 `routeRules`，2026-12-28 已做）
- [ ] **SEO 上线后要做的三件事**（代码侧已完成，上线前跑一遍 `npm run check:seo`）：① 把 `https://<域名>/sitemap.xml` 提交到 Google Search Console 与百度站长资源；② 用 Google「富媒体搜索结果测试」和 Schema.org 验证器跑一次首页与一个科目页，确认面包屑结构化数据被识别；③ 如果百度 / 必应 / 360 要求「站点验证」，把验证 meta 加到 `nuxt.config.ts` 的 `app.head.meta`（不要加到 `htmlAttrs`）
- [ ] 错误提示的传递方式：全站接口用 `createError({ statusMessage: '中文提示' })`，前端读 `e.data.statusMessage` 弹提示；h3 已提示「将来会默认净化 statusMessage」。升级 Nuxt / h3 大版本前要验证中文提示还在，不在了就改成 `message` + 前端读 `e.data.message`
