# 竹简学习台 2.0（quiz-v2）

quiz 站重构：水墨竹简主题 + 科目中间页 + SQLite 索引 + 本地题库 + WebMCP。Nuxt 4 全栈项目，PC 与移动端共用一套路由与接口，组件按断点双形态。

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
app/README.md               前端总览 + middleware / utils / app.vue
app/pages/README.md         8 个页面 = 全部路由
app/components/README.md    28 个组件
app/composables/README.md   11 个可组合函数（页面逻辑）
app/layouts/README.md       2 个布局
app/assets/README.md        4 个样式文件
server/README.md            接口分层与约定 + routes/
server/api/README.md        42 个接口清单（方法 / 网址 / 权限 / 审计）+ AI 密钥
server/utils/README.md      12 个数据层文件
shared/README.md            前后端共用：WebMCP 工具定义 + 题库校验器 + 题库格式示例（samples/）
scripts/README.md           建库脚本 + 样式生成脚本 + WebMCP 自检脚本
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
```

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
- **本地题库**：浏览器 localStorage，答题 / 背诵各一份，永不入库。
- **App 跨域密钥**（2026-12-30 加）：环境变量 `NUXT_APP_KEY`，全局一个，不建表、不做管理页。网页与接口同源，**不要密钥**；Android App（Capacitor，在 `main-app` 分支）跨域调接口，必须带 `Authorization: Bearer <密钥>`。校验在 `server/middleware/app-key.ts`，只拦 `/api/**` 的跨域请求（规则表见 `server/README.md`）。**线上没配它，App 就连不上，网页不受影响**；`.env.example` 里有生成命令。密钥是运行时读的，改了重启进程即可。**管理员在网页后台「题库管理」页的标题下就能看到它**（点一下复制；接口 `GET /api/app-key`，只认登录会话、不接受 AI 密钥，响应 `Cache-Control: no-store`）。几条事实：它不是程序生成的、也不会重启就变——由运维生成一次，线上放在 pm2 的 `ecosystem.config.cjs` 的 `env` 里（仓库外），生产进程不读 `.env`；仓库里只有空默认值与变量名；它不进前端产物（`runtimeConfig` 顶层键只在服务端可见，实测抓过各页面 HTML 与静态资源都没有它）。
- **AI 代理怎么用这个站点**：两种方式——① 浏览器里的代理走 WebMCP（`document.modelContext`，19 个工具，公开的全站都有、管理的只在后台页登录后出现）；② 没有浏览器的代理在后台「密钥」页签生成 `sk-…` 密钥，带请求头 `Authorization: Bearer sk-…` 直接调接口（现在生成的密钥都是读写，可读可写）。说明书在 `/.well-known/webmcp.md`，机器可读清单在 `/.well-known/webmcp`。
- **双端同步**：PC 与手机是同一套功能的两副形态，改了一端要同步改另一端。
- **样式**：`design.css` 是生成物，日常改样式写 `app.css`；断点统一 768px。

## 目录速览

```text
app/          前端：pages（8 页）· components（28 个）· composables（11 个）· layouts · middleware · assets/css · utils
server/       接口：api/（42 个）· routes/（.well-known 清单）· middleware/（App 跨域密钥）· utils/（11 个数据层文件）
shared/       前后端共用：WebMCP 的 19 个工具定义、题库结构校验器 bank-validate.ts
scripts/      migrate.ts（建库）· gen-design-css.mjs（生成样式）· check-webmcp.ts（WebMCP 自检）
data/         运行时数据（index.db、题库 JSON、知识点 PDF、安装包、会话密钥）
public/       guofeng.js（设计稿运行时）· img/（背景图 + 图标源）· .well-known/webmcp.md
```

## 上线前待办

- [ ] 改掉本地超管 `admin / admin123`
- [ ] **确认线上域名**：`nuxt.config.ts` 的 `site.url` 现在是 `https://quiz.ozif.codes`（与旧站线上代码一致；之前这里写的是 cozif、带着「待核对」）。规范链接、站点地图、`robots.txt`、分享卡片全都从它取，**域名错了比不配还糟**。如果实际是别的域名：改这里后重新构建，或部署时给进程设 `NUXT_SITE_URL=https://…`（不用重新构建，但预渲染的 `/hub` 里仍是旧域名）。测试 / 预览环境另设 `NUXT_SITE_INDEXABLE=false`，整站不收录
- [ ] **WebMCP 在真实站点上要满足两个条件**：HTTPS（安全上下文）；Chrome / Edge 默认没开，需要注册 Origin Trial 并把令牌加进 `<head>`（`<meta http-equiv="origin-trial" content="…">`，可在 `nuxt.config.ts` 的 `app.head.meta` 里加）。不满足时代码自动空转，站点其它功能不受影响；拿 AI 密钥走 HTTP 的代理不依赖这两条
- [ ] **WebMCP 已改为凭 AI 密钥**（2026-12-28）：浏览器里的管理类工具不再用登录会话。要在哪个浏览器上让 AI 用管理工具，就在那个浏览器登录后台 → 密钥页生成一把密钥 → 点「复制」（明文只显示这一次，同时记到本浏览器）；审计里凭密钥做的操作显示为「某某的AI助手」
- [ ] **AI 密钥上线前确认**：密钥是 Bearer 凭据，泄露等于该管理员的接口权限；确认 nginx 不把 `Authorization` 头写进访问日志，以及站点的 CSP（如果有）不影响代理调用
- [ ] 部署流程：`npm ci` → `npm run migrate`（或 `--from`）→ `npm run build` → 在项目根目录启动；确认 `better-sqlite3` 在服务器上编译正常。**每次更新代码后的流程**：`git pull` → `npm run build`（依赖没变不用 `npm ci`）→ `npm run migrate`（给表补列、导入新数据；幂等）→ 重启进程
- [ ] **从旧站迁移时，版本发布数据要单独搬**（2026-12-28 线上实际踩到）：新版不读旧站的 `releases.json`，读 `releases` 表。把旧站 `data/release/apks/*` 拷到新站 `data/release/apk/`、`ota/*` 拷到 `data/release/ota/`、`releases.json` 拷到 `data/release/releases.json`，再跑一次 `npm run migrate` 才会导入；只拷文件不跑脚本，发布页是空的、已发布的手机 APP 检查更新拿不到版本号
- [ ] **线上配 `NUXT_APP_KEY`**（2026-12-30 加的跨域密钥中间件）：部署这一版后，在 pm2 的 `ecosystem.config.cjs` 里设 `NUXT_APP_KEY`（随机 32 位，生成命令见 `.env.example`）并重载。不配的话网页一切正常，但 Android App 连不上。**同时核对 nginx 反代透传了 `Host`**（`proxy_set_header Host $host` 或 `$host:$server_port` 都可以——中间件比较前会去掉默认端口）：不透传的话网页版自己的 POST（后台登录、上传题库）会被当成跨域而 401。**2026-12-30 第一次上线就踩过**：旧写法 `$host:$server_port` 带端口，中间件起初精确比较 → 网页所有写操作 401，线上改 nginx 止血，随后中间件改成规范化比较（`server/middleware/app-key.ts` 的 `normalizeHost`）
- [ ] nginx 反代：`/api/knowledge/download` 与 `/api/releases/download` 走流式，确认 `proxy_buffering` 配置；并把 `data/.auth-secret` 与 `data/` 目录纳入备份。**不要让 nginx 吞掉后端的 `X-Robots-Tag` 响应头**（后台、接口、错误页靠它告诉搜索引擎不收录）
- [x] 旧路由 301：`/quiz` → `/hub?mode=quiz` 等（`nuxt.config.ts` 的 `routeRules`，2026-12-28 已做）
- [ ] **SEO 上线后要做的三件事**（代码侧已完成，上线前跑一遍 `npm run check:seo`）：① 把 `https://<域名>/sitemap.xml` 提交到 Google Search Console 与百度站长资源；② 用 Google「富媒体搜索结果测试」和 Schema.org 验证器跑一次首页与一个科目页，确认面包屑结构化数据被识别；③ 如果百度 / 必应 / 360 要求「站点验证」，把验证 meta 加到 `nuxt.config.ts` 的 `app.head.meta`（不要加到 `htmlAttrs`）
- [ ] 错误提示的传递方式：全站接口用 `createError({ statusMessage: '中文提示' })`，前端读 `e.data.statusMessage` 弹提示；h3 已提示「将来会默认净化 statusMessage」。升级 Nuxt / h3 大版本前要验证中文提示还在，不在了就改成 `message` + 前端读 `e.data.message`
