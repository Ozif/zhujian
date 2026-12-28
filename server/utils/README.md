# server/utils/ — 数据层

> 接口背后真正干活的地方。**不碰 HTTP、不碰 `event`**（只有标注「需要 event」的函数例外），失败一律返回 `Error` 实例（身份校验是其子类 `AuthError`）而不是 throw。上层文档见 [`../README.md`](../README.md)。

## 一览

| 文件 | 管什么 |
|---|---|
| `subjects.ts` | 科目的种子数据（首次建库时灌进表）+ 按文件名前缀识别科目（关键字从 `subjects` 表读）+ 新建 / 编辑科目的参数校验。**科目本身在后台管理，不再写死在代码里** |
| `db.ts` | SQLite 连接、全部建表语句、索引列表查询、科目表的增删改与种子回填 |
| `bank.ts` | 题库 JSON 与知识点 PDF 的文件读写（`data/` 下文件的唯一读写口） |
| `sync.ts` | 索引同步：扫目录 → 比对 → 补建 / 更新 / 清除；题库 id 规则 |
| `validate.ts` | 题库结构校验（后台上传与浏览器本地导入共用） |
| `knowledge.ts` | `knowledge_items` 表的增删改 |
| `notice.ts` | 公告（`notices` 表）的增删改查；`NOTICE_MAX_LENGTH` 正文长度上限 |
| `auth.ts` | 管理员登录、会话 cookie、AI 密钥校验、权限判定、管理员查询 |
| `password.ts` | 密码哈希（scrypt） |
| `audit.ts` | 审计日志的写入与查询 |
| `webmcp-manifest.ts` | 生成 WebMCP 机器可读清单（`/.well-known/webmcp`），数据来自 `shared/utils/webmcp-tools.ts` |
| `sitemap.ts` | 站点地图的数据来源：固定页面 + 有内容的科目页（只读，不碰 `event`） |

---

## `subjects.ts` — 科目

2026-12-28 起**科目入库**（`subjects` 表，后台「题库管理 → 科目」子页签可增删改），这个文件不再写死「有哪些科目」，只剩三件事：

- `SUBJECT_SEEDS`：**首次建库（`subjects` 表为空）时**灌进表的 8 个科目——`code` / 名称 / 印章字 / 排序 / 识别关键字 / 一句话简介。`code` 同时是路由参数（`/quiz/dianqi`）、题库 id 的一段（`quiz:dianqi:…`）与知识点目录名（`data/knowledge/dianqi/`）。之后管理员删掉的科目不会再回来（种子只在空表时灌）。
- `matchSubjectByFileName(fileName, db)`：按**文件名前缀**找科目——文件名以某科目的「科目名称」或它任一关键字开头，就归这个科目（按 `sort` 顺序，先命中先得）。关键字从 `subjects` 表读（所以连接由调用方传入），后台改了关键字这里立刻跟着变。返回科目 code 或 `null`；识别不出时同步索引会记入 `errors`，不会静默丢弃。
  把「科目名称」也算作前缀，是因为后台上传题库会把文件名写成「科目名称_标题.json」。
- `parseSubjectInput(body, withCode)`：新建 / 编辑科目的参数校验，返回校验通过的 `SubjectInput` 或 `Error`（message 可直接回给前端）。规则：科目码 `SUBJECT_CODE_PATTERN`（1～32 位小写字母或数字、以字母开头）、名称 ≤ 30 字、印章字恰好一个字、排序 0～9999 的整数、简介 ≤ 100 字、单个关键字 ≤ 20 字（去空白、去重）。
  另有 `parseKeywords(text)` 解析表里的 `keywords` 列（JSON 数组文本）。

目前库里的 8 科（种子）：

| code | 科目 | 关键字 | 说明 |
|---|---|---|---|
| `dianqi` | 发电厂电气部分 | `发电厂电气` | 线上已归档题库文件（考完），本地仓库里还留着 3 套 |
| `falv` | 电力法律法规 | `电力法律`、`电力法规` | |
| `xiandai` | 线性代数 | `线性代数` | |
| `redian` | 热电转换 | `热电` | 目前只有知识点资料（两条飞书链接），没有题库；学习页的答题 / 背诵模式会自动隐藏它 |
| `sixiu` | 思想道德与法治 | `思想道德与法治` | |
| `wulianwang` | 物联网 | `物联网` | 题库里含热电转换的题 |
| `shengwuzhi` | 生物质 | `生物质` | |
| `dianlidianzi` | 电力电子 | `电力电子` | |

## `db.ts` — 索引库

- `DDL`：全部建表语句。八张表：`subjects`、`banks`、`knowledge_items`、`admins`、`ai_keys`、`audit_logs`、`releases`、`notices`。
- `initSchema(db)`：在给定连接上建表 + **给已有的表补新列** + 灌种子科目。**`scripts/migrate.ts` 与运行时共用它**，保证两处表结构一致。
- `seedSubjects(db)`（只被 `initSchema` 调用）：种子科目**只在 `subjects` 表为空时整批灌入**；表不空时只做「老库补列」——科目入库之前建的库里已有这 8 行但没有关键字和简介，按 `code` 把这两列补上（条件是 `keywords IS NULL`，后台新建的科目一定带 keywords，不会被覆盖），不新增行。
- `getDb()`：全局唯一连接（WAL 模式），路径 = 当前工作目录下的 `data/index.db`，首次调用时顺带建表。
- **给老表加列的流程**：`CREATE TABLE IF NOT EXISTS` 对已经建好的表不起作用，所以要改两处——① 上面的 `DDL`（给新库用）；② `COLUMN_MIGRATIONS` 列表加一项 `{ table, column, definition }`，`migrateColumns()` 启动时会按 `PRAGMA table_info` 检查、缺了才 `ALTER TABLE`（幂等，对已经建了库的部署生效）。目前有：`releases` 的 `has_web` / `app_version_code` / `ota_file` / `ota_sha256` / `ota_size` / `ota_min_apk_code`，`audit_logs.via`，`subjects` 的 `keywords` / `intro` / `created_by` / `created_at` / `updated_at`，`banks.uploaded_by`（经后台上传题库的管理员）。
- 列表查询：`listSubjectsWithCounts()`（公开科目列表 + 各模式计数）、`listBanks(subject, mode)`（每行带 `uploader_name`，`LEFT JOIN admins` 取上传人姓名；直接放文件同步来的题库为 `null`——接口层只把这一项给带登录身份的请求）、`getBankMeta(id)`、`listKnowledge(subject)`、`getKnowledgeMeta(id)`。
- **科目表的增删改**（接口在 `server/api/subjects/`）：`listSubjectsForAdmin()`（后台列表：多了关键字、创建人姓名 `creator_name`、时间；创建人已删除的仍显示原姓名）、`getSubjectForAdmin(code)`、`createSubject(code, input, createdBy)`（科目码重复返回 `Error`）、`updateSubject(code, input)`（**科目码不可改**，它被题库 id 与知识点目录引用）、`deleteSubjectCascade(code)`（**级联删除**：在一个事务里删掉该科目的 `banks`、`knowledge_items` 行和科目本身，返回被删的行供接口层接着删题库 JSON / PDF 文件；科目不存在返回 `Error`）。
  种子科目的 `created_by` 为空，前端显示「系统」。

原则：**这里只做索引查询，绝不读题库正文**；列表接口因此 0 文件 IO。

两个和管理员有关的库层事实：

- `admins.status` 有三个值：`active` 启用 / `disabled` 停用 / `deleted` 已删除。「删除管理员」只把它改成 `deleted`，行不删。
- 连接默认开启外键约束，`ai_keys.admin_id`、`audit_logs.admin_id` 都引用 `admins(id)`——这就是管理员不能硬删除的原因（登录过的管理员一定有审计记录，硬删除会被数据库拒绝）。

## `bank.ts` — 文件读写

`DATA_ROOT` = 当前工作目录下的 `data/`。所有路径参数都是**相对 `data/` 的路径**，统一经 `resolveDataPath()` 解析，越界（`..` 逃出 `data/`）返回 `Error`。

| 函数 | 做什么 | 成功返回 | 失败返回 |
|---|---|---|---|
| `readBankJson(filePath)` | 读题库 JSON | 解析后的对象 | `Error` |
| `writeBankJson(filePath, content)` | 写题库 JSON（2 空格缩进，自动建目录） | `null` | `Error`（调用方据此删文件补偿） |
| `deleteBankJson(filePath)` | 删题库 JSON；文件不存在视为成功 | `null` | `Error` |
| `saveKnowledgePdf(subject, fileName, buf)` | 只收 `.pdf`，文件名去掉危险字符，落 `knowledge/{科目}/` | `{ filePath, size }` | `Error` |
| `deleteKnowledgePdf(filePath)` | 删 PDF；不存在视为成功 | `null` | `Error` |

## `sync.ts` — 索引同步

- `bankIdOf(mode, fileName, subject)`：题库 id 规则 `{mode}:{科目}:{文件名不含 .json}`；`parseBankId(id)` 反解。
- `syncIndexFromDataDir(db, dataDir, removeMissing)`：扫 `data/quiz`、`data/recite` 下全部 `.json`（跳过 `index.json`，那是给 AI 看的格式示例）→ 与 `banks` 表比对 → 新文件补建、修改时间变了更新、`removeMissing=true` 时清除没有文件对应的行。返回 `SyncReport { added, updated, removed, errors }`，后台直接展示。
  纯函数、不依赖 Nitro、连接由调用方传入——**后台「同步索引」传 `true`，建库脚本 `migrate.ts` 传 `false`**。幂等，可反复执行。
  写索引用的是 `INSERT … ON CONFLICT(id) DO UPDATE`（只改列出来的列），不是 `INSERT OR REPLACE`：REPLACE 是整行替换，会把没列出的 `uploaded_by`（上传人）冲成空。
  科目靠 `matchSubjectByFileName(fileName, db)` 识别（关键字从 `subjects` 表读）：后台新建科目或改了关键字之后，点一次「同步索引」，题库才会按新规则重新归类。

## `validate.ts` — 题库校验

`validateBankPayload(parsed)` → `{ ok, errors[] }`，`errors` 是逐条中文（形如「第 3 题：answer 不能为空」），前端弹窗直接展示。规则按旧站题库核实：

- 顶层必须是对象；`meta.title` 非空；`questions` 是非空数组；
- `type` 只能是 `single` / `multiple` / `gap` / `short`；
- 选择题：`options` 至少 2 项、`key` 是 A–Z 单字母且不重复；`answer` 是由合法 key 组成的字符串，单选只能 1 个；
- 填空：`answer` 是非空字符串数组（每空一个）或非空字符串；简答：非空字符串。

另有 `QUESTION_TYPES` 白名单与 `isLegalQuestionType()`（API 参数校验用）。

## `knowledge.ts` — 知识点记录

`createKnowledge(input)` → 新记录 id；`updateKnowledge(id, { title?, url? })` → 是否成功；`deleteKnowledge(id)` → 是否成功。`input.kind` 为 `'pdf'`（带 `file_path`、`size_bytes`）或 `'link'`（带 `url`）。PDF 文件本身的读写不在这里，在 `bank.ts`。

## `auth.ts` — 登录与权限

- `COOKIE_NAME = 'zj_admin'`；`AdminSession` 是「当前登录者」的形状（id / name / role，`viaApiKey` 为 true 表示这次是凭 AI 密钥认证的）。
- `AuthError`：身份校验失败的返回值，是 `Error` 的子类，多一个 `statusCode`（401 没有可用身份 / 403 身份有效但权限不够）。接口层统一写 `if (auth instanceof AuthError) throw createError({ statusCode: auth.statusCode, statusMessage: auth.message })`。
- `requireAuth(event, options?)`（需要 event）：**先看登录会话 cookie，没有可用的会话再看有没有带 AI 密钥**。成功返回 `AdminSession`，失败返回 `AuthError`。`options.allowApiKey` 传 `false` 时只认登录会话（生成 / 删除密钥、管理员账号增删改这几个接口用它）。
- `sessionFromCookie(event)`：会话 cookie 的校验——读 cookie → 验签 → 查管理员是否仍为启用状态。**每次请求都查库**，所以停用或删除一个管理员立即生效。
  cookie 的内容是 `管理员id.过期时间.签名` 三段，签名是前两段的 HMAC-SHA256，比对用 `timingSafeEqual`；cookie 属性 `httpOnly` + `sameSite=lax`。
- `requireApiKey(event)`（需要 event）：校验请求头 `Authorization: Bearer sk-…`。库里只存密钥的 sha256，这里把明文再算一次去比对；密钥必须 `active`、创建者必须 `active`；**只读密钥（scopes 不含 `webmcp:rw`）发非 GET / HEAD 请求返回 403**。成功时以创建者的身份生成 `AdminSession`。
- `requireSuperAdmin(event, options?)`（需要 event）：在上面的基础上要求 `role === 'super_admin'`。
- `issueSession(event, adminId)`（需要 event）：签发 7 天有效的会话 cookie。签名密钥读 `data/.auth-secret`，不存在就生成。
- 管理员查询三个函数，对「已删除」（`status = 'deleted'`）的处理各不相同，改的时候别混：
  - `listAdmins()`：管理员列表，**不含已删除的**。
  - `getAdminById(id)`：按 id 取（含密码哈希，仅登录与改密时用）。已删除的也取得到，由调用方按 `status` 判断（编辑、再删除都返回 404）。
  - `getAdminByName(name)`：按姓名取（登录、重名检查用）。已删除的不算数——登录时等同账号不存在，名字也可以被新管理员复用（`admins.name` 没有唯一约束）。

## `password.ts` — 密码哈希

`hashPassword(password)` → `salt:hash`（scrypt）；`verifyPassword(password, stored)` → 布尔。独立于 h3，所以 `scripts/migrate.ts` 也能直接引用。

## `audit.ts` — 审计

**身份（`via` 列）**：`session` = 管理员本人在浏览器里登录操作；`key` = 管理员的 AI 助手凭 AI 密钥操作。接口里写 `writeAudit(auth.id, …, auth.viaApiKey === true)`。查询时凭密钥做的记录 `admin_name` 直接是「姓名的AI助手」，审计页与 WebMCP 的 `list_audit` 工具都显示这个。

- `writeAudit(adminId, action, target, ip)`（需要 event 的只有取 IP 那一步，由调用方先调 `getRequestIp`）：写一行日志。
- `listAudit(adminFilter, limit)`：查询，新→旧。
- `getRequestIp(event)`（需要 event）：取真实 IP（反代场景读转发头）。

全部动作名：`login` / `upload_bank` / `edit_bank` / `delete_bank` / `resync_index` / `upload_pdf` / `delete_pdf` / `add_link` / `edit_link` / `delete_link` / `create_release` / `create_key` / `delete_key` / `add_admin` / `edit_admin` / `delete_admin` / `create_notice` / `edit_notice` / `delete_notice` / `create_subject` / `edit_subject` / `delete_subject`。（`revoke_key` / `enable_key` 两个旧动作只剩历史记录里有：吊销 / 启用接口已下线。）后台审计页签把动作名翻成中文显示。

`listAudit()` 用 `LEFT JOIN admins` 带出姓名，所以被删除的管理员他的记录照样显示姓名——审计记录不随管理员删除而消失。

## `webmcp-manifest.ts` — WebMCP 机器可读清单

`buildWebMcpManifest(origin)` → 可直接 JSON 序列化的对象：站点名与简介、两种调用方式的说明（浏览器内 `document.modelContext` / 带 AI 密钥调 HTTP 接口）、`tools` 数组。`tools` 来自项目根目录 `shared/utils/webmcp-tools.ts` 的 `listWebMcpToolMeta()`（去掉执行函数、带上顺序号），每个工具再补上拼好站点源的 `http.url`。

调用方只有两个：`server/routes/.well-known/webmcp.get.ts` 与 `webmcp.json.get.ts`。改工具定义只需要改 `shared/` 那一份，这里不用动。

## `sitemap.ts` — 站点地图的数据来源

`listSitemapEntries()` → `{ loc, lastmod?, changefreq?, priority? }[]`：`/`、`/hub`、`/release` 三个固定页面，加上**有内容的**科目页——某科在 quiz / recite 模式下有题库就列 `/quiz/{code}`、`/recite/{code}`，有知识点资料就列 `/knowledge/{code}`；没有内容的科目页不出现（免得搜索引擎收录到一页「这个科目还没有题库」）。`lastmod` 取该科目最近一次更新（题库看 `banks.updated_at`，知识点看 `knowledge_items.created_at`）。

调用方只有一个：`server/api/__sitemap__/urls.get.ts`，它是 `@nuxtjs/sitemap` 的 `sources`，模块生成 `/sitemap.xml` 时来取并缓存 10 分钟（后台上传题库后最多 10 分钟进站点地图）。后台页与本地题库页不在这里排除，是 `nuxt.config.ts` 的 `sitemap.exclude` 统一排除的。`loc` 只写站内路径，域名由模块按 `site.url` 拼。
