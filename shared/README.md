# shared/ — 前后端共用的代码

> Nuxt 4 约定的目录：这里的代码**前端（`app/`）和服务端（`server/`）都能引用**，用相对路径或 `#shared/…` 别名导入。放这里的条件是「两边都要用、且不依赖任何一边」——它既不能 import `app/` 的东西，也不能 import `server/` 的东西，这样依赖方向上谁也不依赖谁。总览见根目录 [`MAP.md`](../MAP.md)。

目前只有一个文件：

| 文件 | 管什么 |
|---|---|
| `utils/webmcp-tools.ts` | WebMCP 的 19 个工具定义（单一真源） |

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
