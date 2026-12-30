# server/api/ — 接口清单

> 一个文件 = 一个接口。文件名最后一段是 HTTP 方法：`.get.ts` / `.post.ts` / `.put.ts` / `.delete.ts`；`[id]` 是路径参数，`[...path]` 是通配路径。**注意目录名也是路径的一部分**：`banks/put/[id].put.ts` 的网址是 `PUT /api/banks/put/{id}`（不是 `/api/banks/{id}`），`banks/delete/[id].delete.ts` 同理。分层与约定见 [`../README.md`](../README.md)，各接口调用的数据层函数见 [`../utils/README.md`](../utils/README.md)。

## 权限分三档

| 档 | 判定函数 | 含义 |
|---|---|---|
| 公开 | 不判定 | 任何人不登录就能调 |
| 登录 | `requireAuth` → 401 / 403 | 任何状态为「启用」的管理员。身份有两种来源：浏览器登录会话（cookie），或 **AI 密钥**（请求头 `Authorization: Bearer sk-…`，见文末「AI 密钥」） |
| 超管 | `requireSuperAdmin` → 401 / 403 | 角色 `super_admin`（用密钥时看密钥创建者的角色） |

判定失败返回 `AuthError`，接口里统一写 `if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })`：401 = 没有可用身份，403 = 身份有效但权限不够（不是超管、只读密钥要写）。

---

## 公开接口（14 个）

| 方法与网址 | 文件 | 做什么 |
|---|---|---|
| `GET /api/subjects` | `subjects.get.ts` | 科目列表 + 各模式题库数 / 题目数 + 一句话简介（学习页科目卡、各页取科目名）。科目已入库（`subjects` 表，后台可增删改），这里读的是表 |
| `GET /api/__sitemap__/urls` | `__sitemap__/urls.get.ts` | 站点地图的数据源：固定页面 + 有内容的科目页（`@nuxtjs/sitemap` 生成 `/sitemap.xml` 时来取；算哪些页面该收录的逻辑在 `utils/sitemap.ts`） |
| `GET /api/banks?subject=&mode=` | `banks/index.get.ts` | 某科目某模式的题库列表（只查索引）。**带了登录身份时每行多一个 `uploader_name`（经后台上传它的管理员姓名）**，后台题库列表显示「上传：某某」用；匿名请求没有这一项，直接放文件同步来的题库它为 `null` |
| `GET /api/banks/{id}` | `banks/[id].get.ts` | 题库正文——**全站唯一一次读题库 JSON 的地方** |
| `GET /api/knowledge?subject=` | `knowledge/index.get.ts` | 知识点列表（PDF 与链接混排，新→旧）；不传 subject 返回全部 |
| `GET /api/knowledge/download/{id}` | `knowledge/download/[id].get.ts` | PDF 下载（流式，`attachment`）。没有在线预览接口 |
| `GET /api/releases` | `releases.get.ts` | 版本列表，新→旧（发布页、后台发布页签）。每行带 `has_web`（1 = 含网页版本）、`app_version_code`（APP 的整数版本号）与热更新包 `ota_*` |
| `GET /api/releases/download/{apk\|exe\|ota}/{文件名}` | `releases/download/[...path].get.ts` | 安装包 / 热更新包下载；只允许 `apk/`、`exe/`、`ota/` 三个子目录，文件后缀必须与目录一致（`.apk` / `.exe` / `.wgt`）；文件名含中文时按 RFC 6266 给 `filename*` |
| `GET /api/release/app/latest?code=` | `release/app/latest.get.ts` | **APP 检查更新**（已发布的手机 APP 硬编码了这个路径，单数 `release`，不能改名）。`code` = 本机 APK 的版本号；返回 `{ apk, ota }`：`apk` 取 APP 版本号最大的那条发布，`ota` 取「最低兼容版本号 ≤ 本机 < 热更新包所属版本号」的最新一条，没有就是 `null`。响应头 `Cache-Control: no-store` |
| `GET /api/notices` | `notices.get.ts` | 启用中的公告（首页跑马灯用，服务端直出），按 sort 排序 |
| `GET /api/media/{题库id}/{图片路径}` | `media/[id]/[...path].get.ts` | 题目配图：映射到 `data/{mode}/img/…`；防路径穿越，MIME 白名单；**7 天缓存**（`Cache-Control: public, max-age=604800`，2026-12-28 用户要求图片全部 7 天缓存） |
| `POST /api/local-bank/validate` | `local-bank/validate.post.ts` | 本地题库结构校验：只收文本、复用 `shared/utils/bank-validate.ts`、不落盘 |
| `POST /api/admin/login` | `admin/login.post.ts` | 登录：姓名 + 密码 → 签发 cookie `zj_admin`。账号不存在与密码错误返回同一句提示（防枚举）；账号停用返回 403；**已删除的账号等同不存在**（软删除，见下方「仅超管」） |
| `POST /api/admin/logout` | `admin/logout.post.ts` | 退出：清 cookie |

## 需登录（23 个）

| 方法与网址 | 文件 | 做什么 | 审计动作 |
|---|---|---|---|
| `GET /api/admin/me` | `admin/me.get.ts` | 当前登录者。**未登录返回 204**（前端拿到 `undefined`）；带 AI 密钥时返回密钥的创建者 | — |
| `GET /api/app-key` | `app-key.get.ts` | App 跨域访问密钥的明文（后台「题库管理」页标题下显示、点击复制，2026-12-30 用户要求所有管理员都能看）。值就是环境变量 `NUXT_APP_KEY`，服务器没配时 `key` 为空字符串。**只认登录会话，不接受 AI 密钥**（一把 AI 密钥不该能读出另一把密钥）；响应带 `Cache-Control: no-store` | — |
| `POST /api/banks` | `banks/index.post.ts` | 上传题库：校验 → 写文件 → 写索引（记下上传人 `uploaded_by` = 当前管理员）；入库失败删文件补偿。文件名 `{科目名}_{标题}.json` | `upload_bank` |
| `PUT /api/banks/put/{id}` | `banks/put/[id].put.ts` | 编辑题库：校验 → 覆写文件 → 刷新索引（题数 / 修改时间） | `edit_bank` |
| `DELETE /api/banks/delete/{id}` | `banks/delete/[id].delete.ts` | 删除题库：先删索引行 → 再删文件 | `delete_bank` |
| `POST /api/banks/resync` | `banks/resync.post.ts` | 「同步索引」：扫 `data/quiz`、`data/recite` → 补建 / 更新 / **清除失效行**；返回同步报告 | `resync_index` |
| `POST /api/knowledge/file` | `knowledge/file.post.ts` | 上传知识点 PDF（multipart；只收 `.pdf`；有大小上限）；落 `data/knowledge/{科目}/` → 写索引 | `upload_pdf` |
| `DELETE /api/knowledge/file/{id}` | `knowledge/file/[id].delete.ts` | 删除 PDF：先删记录 → 再删文件 | `delete_pdf` |
| `POST /api/knowledge/link` | `knowledge/link/index.post.ts` | 添加链接：标题 + URL | `add_link` |
| `PUT /api/knowledge/link/{id}` | `knowledge/link/[id].put.ts` | 编辑链接：改标题 / URL（URL 必须以 `http(s)://` 开头） | `edit_link` |
| `DELETE /api/knowledge/link/{id}` | `knowledge/link/[id].delete.ts` | 删除链接 | `delete_link` |
| `GET /api/keys` | `keys/index.get.ts` | AI 密钥列表：只回掩码 `key_preview`，**只列启用中的**（密钥已没有「吊销」态，以前被吊销的那些行永远不能用，不再显示）。**按创建者隔离**：普通管理员只拿到自己创建的；超管拿到全部，每行多带 `admin_id`、`admin_name`（密钥页的「所属」列） | — |
| `POST /api/keys` | `keys/index.post.ts` | 生成读写密钥：明文**只在这次响应里出现一次**，库里只存 sha256；密钥归当前登录的管理员所有（`admin_id`），范围固定 `webmcp:rw`（不再接受 `scopes` 参数——用户要求去掉只读密钥，以后生成的都是读写）。**只认登录会话，不接受 AI 密钥**（一把密钥不该能再造出密钥） | `create_key` |
| `DELETE /api/keys/delete/{id}` | `keys/delete/[id].delete.ts` | 删除密钥：直接删掉 `ai_keys` 里的这一行（硬删除，密钥没有「吊销」态），用它调接口立即失效。**只能删自己创建的**（超管不受限）：密钥不存在返回 404，动别人的返回 403。**只认登录会话，不接受 AI 密钥**（一把密钥不该能删掉别的密钥） | `delete_key` |
| `GET /api/notices/list` | `notices/list.get.ts` | 全部公告（含已停用的），后台「公告」页签用 | — |
| `POST /api/notices` | `notices/index.post.ts` | 新建公告：`content`（必填，最多 200 字）+ `sort`（可选，0～9999，越小越靠前） | `create_notice` |
| `PUT /api/notices/put/{id}` | `notices/put/[id].put.ts` | 编辑公告：传什么改什么——`content` / `sort` / `enabled`（停用或启用） | `edit_notice` |
| `DELETE /api/notices/delete/{id}` | `notices/delete/[id].delete.ts` | 删除公告 | `delete_notice` |
| `GET /api/subjects/list` | `subjects/list.get.ts` | **科目管理列表**（后台「题库管理 → 科目」）：全部科目 + 文件名关键字 + 创建人姓名 + 各模式题库数。公开的 `/api/subjects` 只给学习页要用的字段，不带这些 | — |
| `POST /api/subjects` | `subjects/index.post.ts` | 新建科目：`code`（科目码，1～32 位小写字母或数字、以字母开头，创建后不可改）+ `name` + `seal`（单个汉字）+ `keywords`（文件名前缀关键字数组）+ `intro`（一句话简介）+ `sort`。科目码已存在返回 409；校验规则在 `utils/subjects.ts` 的 `parseSubjectInput()` | `create_subject` |
| `PUT /api/subjects/put/{code}` | `subjects/put/[code].put.ts` | 编辑科目：传什么改什么——`name` / `seal` / `keywords` / `intro` / `sort`，没传的沿用原值；科目码不可改 | `edit_subject` |
| `DELETE /api/subjects/delete/{code}` | `subjects/delete/[code].delete.ts` | 删除科目，**级联**（2026-12-28 用户要求）：在一个事务里删掉该科目的题库索引、知识点记录和科目本身，再删对应的题库 JSON 与 PDF 文件，空的知识点目录也删掉——不可逆。前端会先弹确认框写明将删除的数量。文件删失败不影响结果（失败的路径列在返回的 `failedFiles` 里）；科目不存在返回 404 | `delete_subject` |
| `GET /api/audit?admin=` | `audit/index.get.ts` | 审计日志，可按管理员筛选。管理员被删除后他的记录仍保留、仍能查到（带姓名）；**凭 AI 密钥做的操作，管理员一栏显示为「某某的AI助手」**（`via` 为 `key`，本人登录操作为 `session`） | — |

## 仅超管（5 个）

| 方法与网址 | 文件 | 做什么 | 审计动作 |
|---|---|---|---|
| `GET /api/admins` | `admins/index.get.ts` | 管理员列表（不含密码哈希） | — |
| `POST /api/admins` | `admins/index.post.ts` | 添加管理员：姓名 + 密码 + 角色 | `add_admin` |
| `PUT /api/admins/{id}` | `admins/[id].put.ts` | 编辑管理员：改名 / 角色 / 状态 / 重置密码（传什么改什么）；已删除的视同不存在（404） | `edit_admin` |
| `DELETE /api/admins/{id}` | `admins/[id].delete.ts` | 删除管理员；不能删自己。**是软删除**：状态标记为 `deleted`，行本身保留，同时在同一个事务里把该管理员名下的密钥全部删除（直接删 `ai_keys` 行，密钥没有吊销态） | `delete_admin` |
| `POST /api/releases` | `releases/index.post.ts` | 新建发布：版本号 / 名称 / 更新日志 / 系统要求 + `has_web`（是否含网页版本）+ apk、exe、**ota（热更新包 .wgt）**（multipart）+ **`app_version_code`（APP 版本号）**、`ota_min_apk_code`（热更新包的最低兼容版本号，可选）。客户端版本至少传一个安装包或热更新包；**纯网页版本可以不传安装包**。传了 apk / wgt 就必须填 APP 版本号。文本字段与文件后缀**全部校验通过后才落盘**（失败不留孤儿文件）；算 sha256 | `create_release` |

**为什么删除管理员是软删除**：`audit_logs.admin_id`、`ai_keys.admin_id` 两个外键都引用 `admins(id)`，而 better-sqlite3 默认开启外键约束——硬删除一个登录过（有审计记录）的管理员会被数据库拒绝、接口报 500。审计记录又必须保留，所以只打标记：删除后的管理员不能登录（`getAdminByName()` 不认 `deleted`）、不出现在列表（`listAdmins()`）、旧会话立刻失效（`requireAuth()` 只认 `active`），名字也可以被新管理员复用；历史记录里的姓名照常显示。

## AI 密钥（给管理员的 AI 助手用）

后台「密钥」页签生成的 `sk-…` 密钥，可以让没有浏览器登录会话的 agent 直接调上表「需登录」「仅超管」两组接口：

- 请求头 `Authorization: Bearer sk-…`。`requireAuth()` 发现没有可用的登录会话、且请求带了 `Authorization` 头时，会自动改用 `requireApiKey()` 校验（`server/utils/auth.ts`）。
- 以**密钥创建者**的身份生效：接口看到的 `auth.id` / `auth.role` 就是创建者的，所以「仅超管」接口要求创建者是超级管理员；写操作的审计也记在创建者名下。
- 现在生成的密钥都是读写（`webmcp:rw`，可调全部接口），后台不再有「只读 / 读写」可选。库里以前生成的只读密钥（`webmcp:read`）仍按原样生效：只能发 GET / HEAD，写请求返回 403——这段拦截留在 `requireApiKey()` 里作历史兼容。
- 密钥被删除、创建者被停用或删除后立即失效（返回 401）。密钥没有「吊销」态：不要了就在后台「密钥」页签删除。
- **不接受密钥的接口**：`POST /api/keys`、`DELETE /api/keys/delete/{id}`、`/api/admins` 的增删改——它们调用 `requireAuth(event, { allowApiKey: false })`，只认浏览器登录会话。一把密钥不该能再造出密钥、删除别的密钥或改动管理员账号。
- 浏览器里的页面从不带 `Authorization` 头，所以上面的规则对正常使用后台没有任何影响。

每个接口对应的 WebMCP 工具名、参数说明见 `/.well-known/webmcp.md`。

## 不在 /api 下的路由（`server/routes/`）

| 方法与网址 | 文件 | 做什么 |
|---|---|---|
| `GET /.well-known/webmcp` | `routes/.well-known/webmcp.get.ts` | WebMCP 机器可读清单（JSON）：每个工具的 `inputSchema`、行为注解、所需身份、接口完整地址 |
| `GET /.well-known/webmcp.json` | `routes/.well-known/webmcp.json.get.ts` | 与上一项内容完全相同 |
| `GET /robots.txt` | `routes/robots.txt.get.ts` | 搜索引擎爬取规则：允许全站、屏蔽 `/api/`、声明站点地图地址；动态生成，域名取自 `site.url` |

清单由 `server/utils/webmcp-manifest.ts` 生成，数据来自项目根目录 `shared/utils/webmcp-tools.ts`——浏览器端注册的工具也是这一份定义。Markdown 说明书是静态文件 `public/.well-known/webmcp.md`。`/sitemap.xml` 由 `@nuxtjs/sitemap` 模块提供；所有 `/api/**` 的响应都带 `X-Robots-Tag: noindex`（`nuxt.config.ts` 的 `routeRules`），接口不会被当成页面收录。

## 新增一个接口的步骤

1. 数据操作写进 `server/utils/` 对应文件（或新建），失败返回 `Error`；
2. 在 `server/api/` 下按「路径 + 方法」建文件，照 [`../README.md`](../README.md) 里的六步模板写；
3. 需要登录就 `requireAuth`，仅超管 `requireSuperAdmin`，写操作加 `writeAudit`；失败判断统一写 `auth instanceof AuthError` → `createError({ statusCode: auth.statusCode, statusMessage: auth.message })`；
4. 前端在对应页面 / 组件里调用（客户端调用一览见 [`../../app/components/README.md`](../../app/components/README.md)）；
5. 如果这个操作也该开放给 AI 代理，在 `shared/utils/webmcp-tools.ts` 里加或改对应的工具，再跑 `npm run check:webmcp`（见 [`../../scripts/README.md`](../../scripts/README.md)）。
