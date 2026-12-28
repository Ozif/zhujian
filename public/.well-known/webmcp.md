# 竹简学习台 · WebMCP 使用指南（面向 AI 代理）

本站把自己的能力整理成了 **19 个结构化工具**，供 AI 代理（agent）调用。有两种调用方式，覆盖同一批操作：

| 方式 | 适用场景 | 鉴权 | 怎么调用 |
|---|---|---|---|
| **A. 浏览器内 WebMCP** | 代理能操作一个浏览器页面（如通过 Chrome DevTools MCP 在标签页里执行脚本） | 公开工具无需身份；管理类工具凭**管理员在后台配置给这个浏览器的 AI 密钥**（不用登录会话） | `document.modelContext.getTools()` → `executeTool(tool, args)` |
| **B. HTTP + AI 密钥** | 代理只能发 HTTP 请求（脚本、MCP 服务、命令行） | 请求头 `Authorization: Bearer sk-…` | 直接调第 5 节每个工具列出的接口 |

- **机器可读清单**：`/.well-known/webmcp`（或 `/.well-known/webmcp.json`）返回 JSON，含每个工具的 `inputSchema`、行为注解、所需身份与接口地址。本指南与它出自同一份定义，不会不一致。
- **本指南只描述这两种方式**，不要猜测或构造其它接口。
- 所有说明、参数名、返回值里的中文都是站点原样提供的，直接读即可。

---

## 1. 工具挂在哪儿、什么时候出现（方式 A 的挂载规则）

WebMCP 的工具属于注册它的那个页面。本站全部工具都在每个页面上注册，管理类工具挂不挂只看一件事：**这个浏览器里记住了哪位管理员的 AI 密钥**（管理员在后台「密钥」页生成密钥后点「复制」即记下，明文只存在那个浏览器里，不做验证；密钥被删除后工具调用会拿到未授权并自动注销）：

| 分组（清单里的 `auth`） | 工具数 | 出现在哪些页面 | 出现条件 |
|---|---|---|---|
| `public` 公开只读 | 6 | **全站每个页面** | 无需任何身份 |
| `admin` 管理 | 11 | **全站每个页面** | 本浏览器配置了有效的 AI 密钥 |
| `super` 仅超管 | 2 | **全站每个页面** | 配置的密钥，其创建者是**超级管理员** |

所以 `getTools()` 返回空数组或缺少工具时，按下表排查，**不是 bug**：

| 现象 | 原因 | 怎么办 |
|---|---|---|
| 返回 `[]` | 浏览器不支持 WebMCP，或页面脚本还没跑完 | 确认浏览器支持（见 2.1），等页面加载完成再试 |
| 只有 6 个只读工具 | 这个浏览器没有记住 AI 密钥，或记住的密钥已被删除 | 请管理员登录后台「密钥」页，生成一把密钥并点「复制」，然后刷新页面 |
| 少了 `save_web_release`、`list_admins` | 配置的密钥，其创建者不是超级管理员 | 这两个工具仅超管的密钥可用，请勿尝试绕过 |
| 工具列表变了 | 管理员保存 / 更换 / 清除了密钥，或密钥被删除 | 监听 `toolchange` 事件（见 2.5） |

工具的注册与注销完全由站点管理：清除密钥或密钥失效时立即注销管理类工具。**代理不需要、也不应该自己调用 `unregisterTool` 之类接口。**

---

## 2. 方式 A：浏览器内 WebMCP

### 2.1 前置条件

1. **浏览器支持 WebMCP**：`document.modelContext` 存在（Chromium 系的受支持版本；需要 HTTPS 或 localhost）。先检查：`typeof document.modelContext`
2. **在正确的页面上**：见第 1 节
3. **本浏览器记住了 AI 密钥**（管理类工具）：请管理员自己在浏览器里登录后台，到「密钥」页生成一把密钥并在弹窗里点「复制」——密钥明文只显示这一次，点「复制」的同时就记到了这个浏览器。**不要向用户索要、也不要保存任何账号密码**
4. **你的调用环境能执行页面 JS**：例如 Chrome DevTools MCP 的 `evaluate_script`。工具在页面上下文里运行，不在你的进程里

### 2.2 三步调用

```js
// 第一步：发现工具。返回的是完整的 Tool 对象数组（不是字符串）
const tools = await document.modelContext.getTools()

// 第二步：按 name 找到工具，读它的 inputSchema 确认参数
const tool = tools.find(t => t.name === 'list_banks')
// tool.inputSchema => { properties: { subject: {…}, mode: { enum: ['quiz','recite'], … } }, required: ['subject','mode'], … }

// 第三步：执行。第一个参数必须传上面拿到的 Tool 对象本身，不能传工具名
const result = await document.modelContext.executeTool(tool, { subject: 'xiandai', mode: 'quiz' })
```

### 2.3 返回值约定

`result.content[0].text` **恒为 JSON 字符串**，`JSON.parse` 之后：

| 情况 | 结构 | `result.isError` |
|---|---|---|
| 成功 | `{ "ok": true, "data": … }` | 无 / `false` |
| 失败 | `{ "ok": false, "error": { "code": "…", "message": "中文原因" } }` | `true` |

失败时请读 `error.message`（中文）修正参数后重试；`code` 含义：

| code | 含义 | 建议 |
|---|---|---|
| `INVALID_ARGUMENT` | 参数缺失或类型不对，工具入口就拦下了 | 对照 `inputSchema` 改参数 |
| `UNAUTHORIZED` | 没有配置 AI 密钥，或密钥无效 / 已删除 | 请管理员在后台配置一把有效密钥 |
| `FORBIDDEN` | 权限不够（如普通管理员调了超管接口） | 不要重试，告知用户 |
| `NOT_FOUND` | 指定的 id 不存在 | 用 `list_*` 工具重新取 id |
| `VALIDATION_FAILED` | 内容校验不通过（如题库格式错误） | `message` 里有前几条错误，逐条修 |
| `BAD_REQUEST` | 请求不合法（含超过大小限制） | 读 `message` |
| `HTTP_ERROR` / `INTERNAL_ERROR` | 服务端错误 | 稍后重试一次，仍失败则告知用户 |

### 2.4 工具变更事件（长会话建议监听）

```js
document.modelContext.addEventListener('toolchange', async () => {
  const current = await document.modelContext.getTools()
  // 更新你本地的工具清单
})
```

---

## 3. 方式 B：带 AI 密钥直接调 HTTP 接口

适合**没有浏览器**的代理：每个工具都对应一个 HTTP 接口（见第 5 节表格最后一列；完整地址见机器可读清单里的 `http.url`）。

### 3.1 密钥

- 由管理员在本站后台的「密钥」页签生成，形如 `sk-…`。**明文只在生成时显示一次**，站点只保存它的哈希。
- 每把密钥属于生成它的管理员，**调用时以该管理员的身份生效**；`auth` 为 `super` 的接口要求创建者是超级管理员。
- 现在生成的密钥都是**读写**（`webmcp:rw`，可调全部接口），后台不再提供只读密钥。历史遗留的只读密钥（`webmcp:read`）仍只能调 `GET` 接口，发写请求会得到 403。
- 密钥被删除、或创建者被停用 / 删除后立即失效。密钥没有「吊销」状态，不要了就由管理员在后台删除。

**保管**：把密钥当作该管理员的账号凭据对待。不要写进会提交的代码、日志或聊天记录；建议放在环境变量或本地配置文件里。

### 3.2 请求格式

```http
Authorization: Bearer sk-xxxxxxxxxxxxxxxx
Content-Type: application/json
```

- 参数与同名工具的入参一致，放在请求体（JSON）或查询参数里。三个例外：
  - `validate_bank` → `POST /api/local-bank/validate`，请求体是 `{ "raw": "<题库 JSON 的字符串>" }`
  - `upload_knowledge_pdf` → `POST /api/knowledge/file`，`multipart/form-data`，字段 `subject` + `file`（直接传 PDF 二进制，不用 base64）
  - `save_web_release` → `POST /api/releases`，`multipart/form-data`，字段 `version`、`version_name`、`notes_md`、`has_web=1`
- `GET /api/admin/me` 带密钥可查看「这把密钥现在以谁的身份生效」。
- **不接受密钥的接口**：生成 / 删除密钥，以及管理员账号的增删改——这几类不在工具清单里，走 HTTP 时也只认浏览器登录会话（一把密钥不该能再造出密钥、删掉别的密钥或改动账号）。

### 3.3 示例

```bash
# 列出线性代数的答题题库
curl -H "Authorization: Bearer $ZHUJIAN_KEY" \
  "https://<本站域名>/api/banks?subject=xiandai&mode=quiz"

# 添加一条知识点链接（写接口；现在生成的密钥都是读写，可直接调）
curl -X POST -H "Authorization: Bearer $ZHUJIAN_KEY" -H "Content-Type: application/json" \
  -d '{"subject":"falv","title":"电力法学习笔记","url":"https://example.com/note"}' \
  "https://<本站域名>/api/knowledge/link"
```

### 3.4 错误格式

失败时返回非 2xx 状态码，响应体是 JSON，`statusMessage` 是中文原因（校验失败时另有 `errors` 数组）：

| 状态码 | 含义 |
|---|---|
| 401 | 没带密钥 / 密钥无效或已删除 / 未登录 |
| 403 | 权限不够，或**历史遗留的只读密钥调了写接口** |
| 404 | id 不存在 |
| 422 | 参数或内容校验不通过 |
| 413 | 超过大小限制（题库 2MB，PDF 50MB） |

---

## 4. 工具一览

「只读」= 带 `readOnlyHint` 注解，不改任何数据。「重大」= 带 `consequentialHint` 注解，会删除或覆盖数据，调用前先向用户确认。

### 4.1 公开只读（全站每页都有，不用登录）

| 工具 | 作用 | 对应接口 |
|---|---|---|
| `list_subjects` | 列出科目，及各科目在答题 / 背诵 / 知识点三种模式下的题库数、题目数 | `GET /api/subjects` |
| `list_banks` | 列出某科目某模式下的题库（不含题目正文） | `GET /api/banks?subject=&mode=` |
| `get_bank` | 读取一个题库的内容，题数多时可分段取 | `GET /api/banks/{id}` |
| `validate_bank` | 校验题库 JSON 的结构，不保存 | `POST /api/local-bank/validate` |
| `list_knowledge` | 列出知识点资料（PDF 与链接） | `GET /api/knowledge?subject=` |
| `list_releases` | 列出已发布的版本（新→旧） | `GET /api/releases` |

### 4.2 管理（需配置有效的 AI 密钥）

| 工具 | 作用 | 只读 | 重大 | 对应接口 |
|---|---|---|---|---|
| `save_bank` | 上传一个新题库（同名文件会被覆盖） | | ✓ | `POST /api/banks` |
| `edit_bank` | 整体替换一个已有题库的内容 | | ✓ | `PUT /api/banks/put/{id}` |
| `delete_bank` | 删除一个题库（连文件，不可恢复） | | ✓ | `DELETE /api/banks/delete/{id}` |
| `resync_index` | 重新扫描数据目录，让索引与实际文件一致 | | ✓ | `POST /api/banks/resync` |
| `add_knowledge_link` | 添加一条知识点链接 | | | `POST /api/knowledge/link` |
| `edit_knowledge_link` | 修改一条知识点链接的标题或地址 | | | `PUT /api/knowledge/link/{id}` |
| `delete_knowledge_link` | 删除一条知识点链接（不可恢复） | | ✓ | `DELETE /api/knowledge/link/{id}` |
| `upload_knowledge_pdf` | 上传一个知识点 PDF | | | `POST /api/knowledge/file` |
| `delete_knowledge_pdf` | 删除一个知识点 PDF（连文件，不可恢复） | | ✓ | `DELETE /api/knowledge/file/{id}` |
| `list_audit` | 查看审计日志（最近 200 条） | ✓ | | `GET /api/audit?admin=` |
| `list_keys` | 查看 AI 密钥（只有掩码） | ✓ | | `GET /api/keys` |

### 4.3 仅超级管理员（配置的密钥，其创建者须是超级管理员）

| 工具 | 作用 | 只读 | 重大 | 对应接口 |
|---|---|---|---|---|
| `save_web_release` | 登记一个网页版本的发布 | | ✓ | `POST /api/releases` |
| `list_admins` | 列出管理员 | ✓ | | `GET /api/admins` |

---

## 5. 逐工具参数

`*` 为必填。「入参」就是方式 A 里 `executeTool` 的第二个参数，也是方式 B 的请求体 / 查询参数（例外见 3.2）。

### 5.1 `list_subjects`

无参数。返回科目数组，每项：`code`（科目代码，其它工具的 `subject` 参数用它）、`name`、`seal`（印章字）、`desc`（简介）、`counts`（该科目**有内容的**模式各自的题库数与题目数，键为 `quiz` / `recite` / `knowledge`，没有内容的模式不出现）。

科目不是写死的：管理员可以在后台「题库管理 → 科目」里增删改，所以每次都以这里的实时返回为准，不要把代码清单硬编码进提示词。科目的增删改没有开放成工具（只能用登录会话在后台操作）。

```js
const tool = tools.find(t => t.name === 'list_subjects')
const { data } = JSON.parse((await document.modelContext.executeTool(tool, {})).content[0].text)
// data => [{ code: 'xiandai', name: '线性代数', …, counts: { quiz: { bank_count: 6, question_count: 234 }, … } }, …]
```

### 5.2 `list_banks`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `subject` | string | * | 科目代码，见 `list_subjects` |
| `mode` | `"quiz"` \| `"recite"` | * | 答题题库 / 背诵题库 |

返回题库数组，每项含 `id`（题库 id，**后续工具都用它**）、`title`、`question_count`、`source`、`note`、更新时间。不含题目正文。

### 5.3 `get_bank`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | * | 题库 id，取自 `list_banks` |
| `offset` | integer ≥ 0 | | 从第几题开始，默认 0 |
| `limit` | integer 1～500 | | 最多取几题；省略 = 取全部 |

返回 `{ id, total, offset, truncated, bank }`：

- 不传 `limit`：`truncated` 为 `false`，`bank` 是完整题库，**可以原样作为 `edit_bank` 的 `bank` 参数**。
- 传了 `limit`：只截取一段题目，`truncated` 告诉你后面还有没有。大题库请分段读，避免一次拿到过多内容。

### 5.4 `validate_bank`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bank` | object | * | 完整的题库 JSON，结构见第 6 节 |

返回 `{ ok, errors }`。`ok` 为 `true` 时 `errors` 为空。不保存、不入库，可放心调用。

### 5.5 `list_knowledge`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `subject` | string | | 科目代码；省略 = 全部科目 |

返回知识点数组，每项：`id`（`kn_` 开头）、`subject_code`、`kind`（`pdf` / `link`）、`title`；链接带 `url`，PDF 带文件大小。

### 5.6 `list_releases`

无参数。返回版本数组（新→旧），每项含 `version`、`version_name`、`has_web`（1 = 含网页版本）、`notes_md`、安装包文件名 / 大小 / SHA-256、`requirements`、`published_at`（毫秒时间戳）。

### 5.7 `save_bank`（重大）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `mode` | `"quiz"` \| `"recite"` | * | 放进答题还是背诵 |
| `subject` | string | * | 科目代码 |
| `bank` | object | * | 完整题库 JSON，见第 6 节；不超过 2MB |

保存前做结构校验。文件名是「科目名_标题.json」，**同名文件会被覆盖**——改已有题库请用 `edit_bank`。返回 `{ ok, id }`。

### 5.8 `edit_bank`（重大）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | * | 题库 id |
| `bank` | object | * | 完整题库 JSON（整体替换） |

推荐流程：`get_bank`（不带 `limit`）→ 修改 `data.bank` → 传回来。

### 5.9 `delete_bank`（重大）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | * | 题库 id |

索引与 JSON 文件一并删除，不可恢复。

### 5.10 `resync_index`（重大）

无参数。返回 `{ added, updated, removed, errors }`：补建的、更新的、清除的失效索引行，以及跳过的文件与原因。直接在服务器上放过 / 删过 / 改过题库文件之后调用。

### 5.11 `add_knowledge_link`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `subject` | string | * | 科目代码 |
| `title` | string | * | 链接标题 |
| `url` | string | * | 必须以 `http://` 或 `https://` 开头 |

返回 `{ ok, id }`。

### 5.12 `edit_knowledge_link`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | * | 知识点条目 id（`kn_` 开头） |
| `title` | string | | 新标题 |
| `url` | string | | 新地址，须以 `http(s)://` 开头 |

`title` 与 `url` 至少传一个。

### 5.13 `delete_knowledge_link`（重大）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | * | 知识点条目 id |

### 5.14 `upload_knowledge_pdf`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `subject` | string | * | 科目代码 |
| `filename` | string | * | 文件名，必须以 `.pdf` 结尾 |
| `content_base64` | string | * | PDF 文件的 base64（不要带 `data:` 前缀） |

单个文件不超过 50MB；大文件建议改用后台页面上传。同名文件会被覆盖。返回 `{ ok, id }`。

### 5.15 `delete_knowledge_pdf`（重大）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | * | 知识点条目 id（`kind` 为 `pdf` 的条目） |

记录与文件一并删除，不可恢复。

### 5.16 `list_audit`（只读）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `admin` | string | | 只看某个管理员；省略 = 全部 |

返回审计记录（新→旧，最多 200 条），每项：`id`、`admin_id`、`admin_name`、`action`（如 `upload_bank` / `delete_bank` / `add_link`）、`target`、`ip`、`created_at`。审计只增不删，被删除的管理员他的记录仍在。

### 5.17 `list_keys`（只读）

无参数。返回密钥数组：`name`、`key_preview`（掩码）、`scopes`（现在生成的都是 `webmcp:rw`；历史遗留的只读密钥为 `webmcp:read`）、`status`（新建的密钥都是 `active`；历史遗留的可能仍是 `revoked`，这些密钥同样已不可用）、`created_at`。普通管理员只看到自己的；超级管理员看到全部并带 `admin_name`。密钥没有吊销态，不要了会被整行删除、不再出现在这个数组里。

### 5.18 `save_web_release`（重大，仅超管）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `version` | string | * | `x.y.z` 数字格式，如 `0.3.0` |
| `version_name` | string | | 版本名 |
| `notes_md` | string | | 更新日志（Markdown） |

只登记版本信息，发布页的「当前网页版本」立即更新。**网站代码的实际部署仍需在服务器上完成**，本工具不会部署。客户端安装包请在后台页面上传。

### 5.19 `list_admins`（只读，仅超管）

无参数。返回管理员数组：`id`、`name`、`role`（`super_admin` / `admin`）、`status`（`active` / `disabled`）、`last_login_at`。`id` 可用于 `list_audit` 的 `admin` 参数。

---

## 6. 题库 JSON 的结构（`validate_bank` / `save_bank` / `edit_bank` 的 `bank` 参数）

```json
{
  "meta": {
    "title": "线性代数-第一章行列式",
    "source": "线性代数练习题库 2026-2027-1",
    "note": "行列式性质、余子式、代数余子式与行列式计算"
  },
  "llm_prompt": "（可选，给 AI 看的出题说明，程序不使用）",
  "questions": [
    {
      "type": "single",
      "title": "题干，支持 $行内公式$ 与 $$独立公式$$",
      "options": [{ "key": "A", "text": "选项内容" }, { "key": "B", "text": "选项内容" }],
      "answer": "A",
      "analysis": "解析（可选）"
    }
  ]
}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `meta.title` | string | **必填** |
| `meta.source` / `meta.note` | string | 来源 / 备注，可选 |
| `questions[].type` | `single` \| `multiple` \| `gap` \| `short` | **必填**，只有这四种：单选 / 多选 / 填空 / 简答 |
| `questions[].title` | string | **必填**，题干 |
| `questions[].options` | `[{ key, text }]` | 选择题**必填**；`key` 是 A–Z 单个字母，至少 2 项、不重复 |
| `questions[].answer` | string \| string[] | **必填**。选择题是选项 key 字符串（多选如 `"ABD"`）；填空是字符串数组（每空一个）或字符串；简答是非空字符串 |
| `questions[].analysis` | string | 解析，可选 |
| `questions[].answerText` | string | 简答题的答案正文（背诵页用它），可选 |
| `questions[].titleImg` 等 | string[] | 配图路径，如 `img/xxx.png`，可选 |
| `questions[].titleCode` 等 | string | 代码块，可选 |

单份题库不超过 2MB。保存前会做结构校验，建议先调 `validate_bank`。

---

## 7. 端到端示例

### 示例 A：查看线性代数有哪些题库，并读第一份的前 5 题

```js
const tools = await document.modelContext.getTools()
const call = async (name, args) => {
  const tool = tools.find(t => t.name === name)
  const result = await document.modelContext.executeTool(tool, args)
  const payload = JSON.parse(result.content[0].text)
  if (!payload.ok) throw new Error(`${name} 失败：${payload.error.message}`)
  return payload.data
}
const banks = await call('list_banks', { subject: 'xiandai', mode: 'quiz' })
const first = await call('get_bank', { id: banks[0].id, limit: 5 })
console.log(first.total, first.bank.questions)
```

### 示例 B：添加一条知识点链接，再改它的标题

```js
const created = await call('add_knowledge_link', { subject: 'falv', title: '电力法学习笔记', url: 'https://example.com/note' })
await call('edit_knowledge_link', { id: created.id, title: '电力法课堂笔记' })
```

### 示例 C：改一份已有题库（整体替换）

```js
const { id, bank } = await call('get_bank', { id: 'quiz:xiandai:线性代数_ch一' })
bank.meta.note = '补充了 2026 年新题'
await call('edit_bank', { id, bank })
```

### 示例 D：用 HTTP + 密钥校验题库（方式 B）

```bash
curl -X POST -H "Authorization: Bearer $ZHUJIAN_KEY" -H "Content-Type: application/json" \
  -d "{\"raw\": $(jq -Rs . < bank.json)}" \
  "https://<本站域名>/api/local-bank/validate"
```

### 示例 E：通过 Chrome DevTools MCP 操作的代理（伪代码）

```text
1. navigate_page      → https://<本站域名>/      （任意页面都有工具；管理类工具要求这个浏览器已配置 AI 密钥）
2. evaluate_script    → const tools = await document.modelContext.getTools()
                        return tools.map(t => ({ name: t.name, description: t.description }))
3. evaluate_script    → const tool = (await document.modelContext.getTools()).find(t => t.name === 'list_audit')
                        const res = await document.modelContext.executeTool(tool, {})
                        return res.content[0].text
4. 把返回的 JSON 交给模型继续推理
```

---

## 8. 行为守则

1. **参数从只读工具来**：`id`、`subject`、`file` 等标识符先通过 `list_*` 工具获取，不要凭空编造。
2. **重大操作先确认**：带「重大」标记的工具会删除或覆盖数据且不可恢复。调用前向用户复述将要执行的动作，得到确认后再调。
3. **读错误再重试**：`INVALID_ARGUMENT` / `VALIDATION_FAILED` 修正参数后重试；`UNAUTHORIZED` 请管理员配置一把有效的 AI 密钥；`FORBIDDEN` 不要重试。
4. **不碰凭据**：不要索要账号密码；方式 B 的密钥由用户在后台生成后交给你，用完不要留在日志里。
5. **不要绕过**：只使用本指南列出的工具 / 接口；不要自己拼接其它地址，不要调用页面管理接口（注册 / 注销工具）。
6. **写操作会记审计**：所有修改都会记入审计日志；凭 AI 密钥做的操作记在「密钥创建者的姓名 + 的AI助手」名下，与本人登录操作区分开。

---

## 9. 相关地址

| 地址 | 内容 |
|---|---|
| `/.well-known/webmcp` | 机器可读清单（JSON）：每个工具的 `inputSchema`、注解、所需身份、接口地址 |
| `/.well-known/webmcp.json` | 同上 |
| `/.well-known/webmcp.md` | 本指南 |
| `/api/admin/me` | 当前身份（未登录返回 204；带密钥返回密钥创建者） |

想了解 WebMCP 协议本身，请参阅 [Chrome WebMCP 官方文档](https://developer.chrome.com/docs/ai/webmcp) 与 [Edge 的 WebMCP 文档](https://learn.microsoft.com/microsoft-edge/web-ai/webmcp)。

---

*本指南面向自动化代理编写。工具清单变更时，以 `/.well-known/webmcp` 返回的为准。*
