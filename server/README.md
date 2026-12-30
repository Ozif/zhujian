# server/ — 接口（Nitro）

> Nuxt 内置的服务端框架 Nitro。**文件路径就是接口路径**：`server/api/banks/index.get.ts` → `GET /api/banks`，`server/api/banks/[id].get.ts` → `GET /api/banks/{id}`。前端与接口在同一个 node 进程、同一个端口。总览见根目录 [`MAP.md`](../MAP.md)。

与前端共用的代码不放这里，放项目根目录的 [`shared/`](../shared/README.md)（目前有 WebMCP 工具定义和题库校验器两个文件）。

## 目录

| 位置 | 管什么 | 详细文档 |
|---|---|---|
| `api/` | 41 个接口文件：参数校验 + 权限 + 编排 + 审计 + HTTP 状态码 | [api/README.md](api/README.md) |
| `routes/` | 3 个不在 `/api` 下的路由：`/.well-known/webmcp`、`/.well-known/webmcp.json`（WebMCP 机器可读清单）、`/robots.txt` | 本文下方「routes/」 |
| `middleware/` | 1 个 HTTP 中间件：App 跨域访问的密钥校验（`NUXT_APP_KEY`） | 本文下方「middleware/」 |
| `plugins/` | 1 个 Nitro 插件：给出错响应加 `X-Robots-Tag: noindex` | 本文下方「plugins/」 |
| `utils/` | 11 个数据层文件：索引库、文件读写、同步、登录、审计、WebMCP 清单、站点地图…… | [utils/README.md](utils/README.md) |

## 分层：api 只编排，utils 才碰数据

用 express 的说法：`api/` 是路由层，`utils/` 是 service + model。一条铁律——**`api/` 里不直接写 SQL、不直接读写文件；`utils/` 里不碰 `event`、不知道 HTTP 的存在**（只有 `auth.ts` 的 `requireAuth` / `requireApiKey`、`audit.ts` 的 `getRequestIp`、`auth.ts` 的 `issueSession` 这几个需要 cookie / 请求头的函数例外，它们接收 `H3Event`）。

`utils/` 之间也不互相串联业务：`bank.ts`（读写文件）不知道索引库的存在，写完文件后由 `api/` 去调 `db.ts` / `sync.ts` 更新索引。跨模块的「先写文件 → 再写库 → 再记审计」都在对应的 `api/*.ts` 里按顺序写出来。

一个接口文件的标准写法（以 `knowledge/link/[id].put.ts` 为例）：

```ts
export default defineEventHandler(async (event) => {
  const auth = requireAuth(event)                               // ① 权限
  if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })
  const id = getRouterParam(event, 'id') ?? ''                   // ② 取参数
  const body = await readBody(event)
  if (!合法) throw createError({ statusCode: 422, … })            // ③ 校验
  if (!updateKnowledge(id, { … })) throw createError({ statusCode: 404, … })   // ④ 调 utils
  writeAudit(auth.id, 'edit_link', id, getRequestIp(event))       // ⑤ 审计
  return { ok: true }                                            // ⑥ 返回
})
```

## 四条约定

1. **错误：utils 返回 `Error` 实例，api 转 HTTP 状态码。** `utils/` 里的函数失败时不 `throw`，而是返回 `Error`；`api/` 用 `instanceof` 判断后转成 `createError({ statusCode, statusMessage })`。身份校验返回的是 `AuthError`（`Error` 的子类，自带该回的 `statusCode`：401 没有可用身份 / 403 身份有效但权限不够），所以接口里统一写 `auth.statusCode`，不用自己判 401 还是 403。唯一的例外是题库校验：校验器已从 `utils/` 搬到 `shared/utils/bank-validate.ts`（前端 App 本地导入也要用，见 [`../shared/README.md`](../shared/README.md)），它返回 `{ ok, errors[] }`（错误要逐条展示给用户）。常用状态码：400 请求不合法 / 401 未登录 / 403 无权限 / 404 不存在 / 422 参数校验失败 / 413 文件过大。
2. **处理函数返回 `null` = HTTP 204。** `admin/me.get.ts` 未登录时 `return null`，到前端是 204 无响应体，`$fetch` 解析成 `undefined`。前端判断登录态必须 `?? null` + `!= null`。
3. **写操作必记审计。** 每个改数据的接口最后都调 `writeAudit(管理员id, '动作名', 对象, IP)`，动作名清单见 [utils/README.md](utils/README.md#auditts--审计)。
4. **文件是唯一真源，SQLite 只是索引。** 写路径的顺序固定：**先写文件，后写库；入库失败就删文件补偿**（见 `banks/index.post.ts`）。

## 运行时要知道的

- **数据目录取自当前工作目录**：`bank.ts` 的 `DATA_ROOT = join(process.cwd(), 'data')`，`db.ts` 的 `getDb()` 同理。所以**启动服务时必须站在项目根目录**（那里有 `data/`），否则找不到索引库与文件。
- `data/index.db` 是 WAL 模式，运行时旁边会有 `index.db-wal`、`index.db-shm`，正常现象；备份时三个一起备，或停服后再备。
- `better-sqlite3` 是原生 C++ 模块，`nuxt.config.ts` 里用 `nitro.externals.external` 把它排除出打包；换机器部署后要确认它编译正常（`npm rebuild better-sqlite3`）。
- 会话密钥 `data/.auth-secret` 首次启动自动生成；换掉或删除 = 所有管理员被登出。
- 管理员会话 cookie 名 `zj_admin`，HMAC 签名，有效期 7 天（`utils/auth.ts`）。
- **AI 密钥也能当身份用**：请求头 `Authorization: Bearer sk-…`，以密钥创建者的身份生效；只读密钥（`webmcp:read`）只能发 GET / HEAD。校验在 `utils/auth.ts` 的 `requireApiKey()`，由 `requireAuth()` 在没有可用登录会话时自动尝试（`allowApiKey: false` 的接口除外）。
- **线上域名取自 `nuxt.config.ts` 的 `site.url`**：规范链接、站点地图、`robots.txt`、分享卡片都从它取；部署时换域名给进程设 `NUXT_SITE_URL=https://…` 即可，不用重新构建（只对服务端渲染的页面生效，预渲染的 `/hub` 除外）。测试 / 预览环境再设 `NUXT_SITE_INDEXABLE=false`，`robots.txt` 会变成整站 `Disallow: /`、页面全部 `noindex`。
- **渲染方式的分界**（2026-12-28 用户要求「除了管理员后台其他的都上服务端渲染」）：全站 SSR，只有 `/admin`、`/admin/**` 在 routeRules 里 `ssr:false`（纯客户端渲染，登录守卫在客户端跑；与旧站的分工一致）。前台页面直出完整 HTML，预渲染另加 `/hub`。
- **图片全部 7 天缓存**：静态的（`/img/**` 与根下的 favicon、apple-touch-icon、og-image）在 routeRules 里统一 `Cache-Control: public, max-age=604800`；题图接口 `/api/media/**` 的在 handler 里写。文件名没有版本号，所以不加 `immutable`——换了图最多 7 天生效。

## routes/ — 不在 /api 下的路由

`server/routes/` 下的文件路径同样就是网址，只是不带 `/api` 前缀。目前三个文件：

| 文件 | 网址 | 做什么 |
|---|---|---|
| `.well-known/webmcp.get.ts` | `GET /.well-known/webmcp` | WebMCP 机器可读清单（JSON） |
| `.well-known/webmcp.json.get.ts` | `GET /.well-known/webmcp.json` | 同上，多一个带扩展名的地址 |
| `robots.txt.get.ts` | `GET /robots.txt` | 搜索引擎爬取规则：允许全站、屏蔽 `/api/`、声明站点地图地址。按请求动态生成，域名与站点地图同源（不放 `public/` 静态文件，否则得把域名写死） |

清单由 `utils/webmcp-manifest.ts` 的 `buildWebMcpManifest(origin)` 生成，数据来自项目根目录 `shared/utils/webmcp-tools.ts`——与浏览器端注册的工具是同一份定义，所以不会脱节。目录名以点开头（`.well-known`）Nitro 照样识别，实测可用。

给 agent 读的 Markdown 说明书是静态文件，在 `public/.well-known/webmcp.md`（见 [../public/README.md](../public/README.md)）。

站点地图 `/sitemap.xml` 由 `@nuxtjs/sitemap` 模块提供（不在 `routes/` 里）：固定页面与科目页的地址由 `api/__sitemap__/urls.get.ts` → `utils/sitemap.ts` 给出，后台与本地题库页用 `nuxt.config.ts` 的 `sitemap.exclude` 排除。

## middleware/ — HTTP 中间件

Nitro 的 `server/middleware/` 对**每个请求**都跑一遍（在路由处理函数之前）。目前一个文件：

| 文件 | 做什么 |
|---|---|
| `app-key.ts` | **App 跨域访问密钥**（2026-12-30 用户定：App 密钥不做管理，环境变量 `NUXT_APP_KEY` 里配一个全局的即可）。Android App（Capacitor，在 `main-app` 分支；本分支只有这一道服务端中间件）的页面运行在 WebView 自己的源 `https://localhost` 下，调接口属于跨域；网页版的页面与接口同源，不受它影响 |

`app-key.ts` 的规则，按代码顺序：

1. 路径不是 `/api/` 开头（页面、图片、`.well-known`）→ 不干涉。
2. 没带 `Origin`（curl、服务端脚本、浏览器的同源普通 GET）→ 放行。
3. `Origin` 的 host 与请求自己的 host（`Host` 头，或反向代理透传的 `X-Forwarded-Host`）一致 = 同源 → **放行，不要密钥**。比较前两边都规范成同一种写法（`normalizeHost()`：只取第一个——`X-Forwarded-Host` 在多级代理下是逗号列表、转小写、去掉默认端口 `:80` / `:443`）。**这一步是 2026-12-30 线上 P0 换来的**：线上 nginx 旧配置写的是 `proxy_set_header Host $host:$server_port`，Node 收到的 Host 是 `quiz.ozif.codes:443`，而浏览器的 Origin 里不带默认端口；起初用精确比较，网页自己的 POST / PUT / DELETE 全被当成跨域 → 401（后台登录不了、传不了题库）。只比 host、不比协议（全站 https，nginx 另有跳转），与修改前一致。
4. 以下是跨域请求：先设 CORS 头（`Access-Control-Allow-Origin: *`，允许 `Authorization, Content-Type`，预检缓存一天）；`OPTIONS` 预检直接回 204。
5. 读 `useRuntimeConfig().appKey`（即 `NUXT_APP_KEY`；**在处理函数里读，是运行时的值——改了密钥只要重启进程，不用重新构建**）。没配 → 401「服务器未配置 App 密钥」，并 `console.error` 打一行提示：不允许「忘配了就裸奔」。
6. `Authorization: Bearer <密钥>` 与配置不完全一致 → 401「App 密钥无效」。

CORS 用 `*` 是安全的：鉴权走请求头、不走 cookie，不需要回显具体的 Origin；App 端的 `fetch` 也不带 `credentials`。**两种 401 在 App 上看起来是同一句**「App 密钥无效」（前端的 `appFetch` 统一改写的），要分清是密钥错了还是没配，看服务器日志。

改这个文件后用这组用例回归（起产物后直连端口，用 `Host` / `X-Forwarded-Host` / `Origin` 模拟各种反代写法，`POST /api/local-bank/validate` 不需要登录也不落盘，适合作探针）：同源放行——`Host` 不带端口 / 带 `:443` / 带 `:80` / 大小写不同 / `X-Forwarded-Host` 带端口的逗号列表，都要 200；跨域拦截——别的站点、后缀伪装（`quiz.ozif.codes.evil.example`）、非默认端口不同、`Origin: null`，都要 401；跨域 + 正确密钥 200；不带 Origin 200。

## plugins/ — Nitro 插件

| 文件 | 做什么 |
|---|---|
| `robots-error.ts` | 监听 Nitro 的 `error` 钩子，给出错响应（404 / 500 等）加响应头 `X-Robots-Tag: noindex, nofollow`。`routeRules` 只能给已知路径配响应头，配不到「随便哪个不存在的地址」，所以在这里兜底 |
