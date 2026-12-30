# shared/ — 前后端共用的代码

> Nuxt 4 约定的目录：这里的代码**前端（`app/`）和服务端（`server/`）都能引用**，用相对路径或 `#shared/…` 别名导入。放这里的条件是「两边都要用、且不依赖任何一边」——它既不能 import `app/` 的东西，也不能 import `server/` 的东西，这样依赖方向上谁也不依赖谁。总览见根目录 [`MAP.md`](../MAP.md)。

目前有两个文件和一个目录：

| 文件 | 管什么 |
|---|---|
| `utils/webmcp-tools.ts` | WebMCP 的 19 个工具定义（单一真源） |
| `utils/bank-validate.ts` | 题库结构校验（后台上传、浏览器本地导入、Android App 本地导入共用） |
| `samples/` | 题库格式示例：答题版 `bank-quiz.json`、背诵版 `bank-recite.json`（旧站的「示例题库」，2026-12-30 搬来），网页本地题库弹窗（`app/components/LocalBankModal.vue`）的「查看示例格式」显示的就是它；App 分支的导入弹窗共用同一份。说明见 [`samples/README.md`](samples/README.md)——**用普通 `import` 导入，不要用 Vite 的 `?raw`**（Nitro 服务端打包不认） |

## `utils/webmcp-tools.ts` — WebMCP 工具定义

三处共用这一份，保证不会互相脱节：

| 谁用 | 用它的什么 |
|---|---|
| `app/composables/useWebMcp.ts`（浏览器端） | 把工具注册到 `document.modelContext` |
| `server/utils/webmcp-manifest.ts`（服务端） | 生成 `/.well-known/webmcp` 机器可读清单（只取元数据） |
| `scripts/check-webmcp.ts`（自检） | 核对说明书、真调每个工具 |

**不依赖 Nuxt 的自动导入**（三处都会直接引用它），只用全局 `fetch` / `FormData` / `File`。

### 一个工具长什么样

```ts
defineTool({
  name: 'save_bank',                       // 全站唯一，ASCII 字母 / 数字 / _ - .
  summary: '一句话中文用途',                 // 清单用
  description: '给 agent 看的说明……',        // 注册到浏览器的那段话，要写清楚参数从哪来
  inputSchema: { type: 'object', properties: {…}, required: […], additionalProperties: false },
  annotations: { consequentialHint: true }, // readOnlyHint 只读 / consequentialHint 会删或覆盖数据
  auth: 'admin',                           // 'public' 不用登录 / 'admin' 要登录 / 'super' 仅超管
  http: { method: 'POST', path: '/api/banks' },   // 对应的接口，给拿 AI 密钥直接调 HTTP 的 agent 用
  run: (args) => apiFetch(…),              // 真正做事：调本站接口
})
```

### 约定

- **返回值**沿用旧站：工具不抛错，统一返回 `{ content: [{ type: 'text', text }] }`，`text` 恒为 JSON 字符串——成功 `{ ok: true, data }`，失败 `{ ok: false, error: { code, message } }` 且 `isError: true`（`message` 是中文原因）。`defineTool()` 负责把 `run` 的结果和异常都包成这个形状。
- **鉴权不在工具里做**：工具在页面里执行，请求自动带浏览器的 cookie，由后端 `requireAuth` / `requireSuperAdmin` 把关；工具只靠 `auth` 字段决定「挂不挂」（挂载策略在 `app/composables/useWebMcp.ts`）。
- **参数先在入口校验**：`readString` / `readEnum` / `readObject` / `readOptionalInt` 不合格就返回 `INVALID_ARGUMENT`，不发请求。
- **接口错误码映射**：401 → `UNAUTHORIZED`、403 → `FORBIDDEN`、404 → `NOT_FOUND`、422 → `VALIDATION_FAILED`、400 / 413 → `BAD_REQUEST`、其它 → `HTTP_ERROR`；原因优先取接口的 `statusMessage`。

### 导出

| 导出 | 用途 |
|---|---|
| `WEBMCP_TOOLS` | 全部工具，顺序即说明书与清单的顺序 |
| `WEBMCP_PUBLIC_TOOLS` | `auth = 'public'` 的（全站每页都挂） |
| `WEBMCP_ADMIN_TOOLS` | `auth` 为 `admin` 或 `super` 的（只在后台页挂） |
| `listWebMcpToolMeta()` | 去掉执行函数、带上顺序号的元数据（清单用） |
| 类型 `WebMcpToolDef` / `WebMcpToolResponse` / `WebMcpAuth` / `WebMcpErrorCode` | 给调用方标注类型 |

### 加一个工具的步骤

1. 在 `WEBMCP_TOOLS` 里按分组位置加一个 `defineTool({ … })`，绑定到已有的接口（接口没有就先在 `server/api/` 里加）；
2. 手动同步说明书 `public/.well-known/webmcp.md`（工具一览表 + 逐工具参数 + 必要的示例）；
3. 启动站点，跑 `npm run check:webmcp`——它会告诉你定义、说明书、接口绑定哪里没对上；
4. 在支持 WebMCP 的浏览器里打开对应页面，`await document.modelContext.getTools()` 确认工具出现。

## `utils/bank-validate.ts` — 题库结构校验

`validateBankPayload(parsed)` → `{ ok, errors[] }`：`parsed` 是 `JSON.parse` 之后的任意值，`ok` 为 `false` 时 `errors` 至少一条，是逐条中文（形如「第 3 题：answer 不能为空」），前端弹窗直接展示。规则按旧站题库核实：顶层必须是对象、`meta.title` 非空、`questions` 是非空数组；`type` 只能是 `single` / `multiple` / `gap` / `short`；选择题 `options` 至少 2 项、`key` 是 A–Z 单字母且不重复，`answer` 由合法 key 组成（单选只能 1 个）；填空 `answer` 是非空字符串数组（每空一个）或非空字符串，简答是非空字符串。另有 `QUESTION_TYPES` 题型白名单、`isLegalQuestionType()`（API 参数校验用）与类型 `BankValidateResult`。

2026-12-30 从 `server/utils/validate.ts` 原样搬来（导出不变）。三个场景共用这一份，保证规则不会互相脱节：

| 谁用 | 用它的什么 |
|---|---|
| `server/api/banks/index.post.ts`、`server/api/banks/put/[id].put.ts`（后台上传 / 编辑题库） | `validateBankPayload()`，通过才写文件 |
| `server/api/local-bank/validate.post.ts`（浏览器本地题库导入的校验接口） | `validateBankPayload()`，只收文本、不落盘 |
| `app/components/app/ImportBanksModal.vue`（Android App 导入本地文件 / 粘贴） | `validateBankPayload()`——App 导入本地文件时没有服务器可调，必须在本机校验 |

- **为什么放 `shared/`**：前端与服务端都要用同一份规则，而 App 导入本地文件时根本没有服务器可调；`shared/` 是 Nuxt 里前后端都能引用、且不依赖任何一边的位置。文件里没有一行 `import`，只用全局的数组与字符串方法；纯函数、不 throw、不碰文件。
- **不依赖 Nuxt 的自动导入**：上面四处引用都写显式相对路径（如 `'../../../shared/utils/bank-validate'`），服务端的接口文件与 App 的组件拿到的是同一份代码。
