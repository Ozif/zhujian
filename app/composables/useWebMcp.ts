// @description WebMCP 注册（基于 @vueuse/core 的 useWebMCP）+ 管理类工具用的 AI 密钥
// 鉴权（2026-12-28 用户要求「WebMCP 一律改为用密钥来使用」）：
//   公开工具不需要身份。管理类 / 超管类工具的请求只带 AI 密钥（请求头 Authorization: Bearer sk-…），不再用浏览器的登录会话。
//   密钥怎么来（用户要求「密钥只在创建的时候可见，弹窗里给一个复制按钮，点完复制就关、不再显示，不需要验证」）：
//   管理员在后台生成密钥后点「复制」的那一下，页面顺手把这把密钥记到本浏览器的 localStorage（连同创建者的姓名与角色——
//   生成的那一刻页面就知道是谁），之后 WebMCP 的管理类工具就凭它，不再做任何验证步骤。
//   密钥若日后被删除：工具调用会拿到未授权，本文件随即清掉本地记录、注销管理类工具（被动失效，不主动去问服务器）
// 挂载与卸载：
//   全部工具都在 app.vue 的 setup 里同步注册。Nuxt 是单页应用，路由切换不会卸载根组件，所以整站只需注册一次；
//   关掉页面后文档销毁，工具随之消失。管理类工具靠 enabled 控制：本浏览器没有密钥 → 一个都不挂；
//   有 → 按密钥创建者的角色挂；清除密钥或密钥被删除 → 立即注销
// 两个注意点：
//   - 必须在 setup 顶层同步调用。useWebMCP 靠「当前作用域」登记清理函数，放进 onMounted 里会拿不到作用域，卸载时就不注销了
//   - 浏览器不支持 WebMCP（document.modelContext 不存在）时 useWebMCP 自动空转；服务端渲染阶段同样空转（那时也没有 localStorage）
// @see ../../quiz-v2-目录树.md；说明书 public/.well-known/webmcp.md
import { useWebMCP } from '@vueuse/core'
import { setWebMcpApiKeyProvider, WEBMCP_ADMIN_TOOLS, WEBMCP_PUBLIC_TOOLS } from '../../shared/utils/webmcp-tools'

/** 本浏览器保存 WebMCP 密钥的 localStorage 键（存一段 JSON） */
const STORAGE_KEY = 'zhujian.webmcp.key'

/** 本浏览器记录的 WebMCP 密钥 */
export interface WebMcpKeyState {
  /** 密钥明文；没有为 null */
  key: string | null
  /** 密钥创建者的姓名与角色（生成密钥时页面就知道）；没有为 null */
  name: string | null
  role: 'super_admin' | 'admin' | null
  /** 这把密钥在后台里的名称，只用来在密钥页显示是哪一把 */
  keyName: string | null
}

/** 一份「本浏览器没有密钥」的初始状态 */
function emptyKeyState(): WebMcpKeyState {
  return { key: null, name: null, role: null, keyName: null }
}

/**
 * @description 管理类工具用的 AI 密钥：读写本浏览器记住的那把密钥
 * @returns state 共享状态；load 启动时读取本地记录；remember 记住一把密钥；clear 清除
 */
export function useWebMcpKey() {
  const state = useState<WebMcpKeyState>('webmcp-key', emptyKeyState)

  /** 页面启动时调用：读取本浏览器记住的密钥。只在浏览器里做，服务端渲染时没有 localStorage */
  function load(): void {
    if (!import.meta.client) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      const saved = raw ? JSON.parse(raw) as Partial<WebMcpKeyState> : null
      state.value = saved && typeof saved.key === 'string' && saved.key
        ? { key: saved.key, name: saved.name ?? null, role: saved.role ?? null, keyName: saved.keyName ?? null }
        : emptyKeyState()
    } catch {
      state.value = emptyKeyState()
    }
  }

  /**
   * @description 记住一把密钥供本浏览器的 WebMCP 使用（生成密钥后点「复制」时调）
   * @param key 密钥明文
   * @param name 创建者姓名
   * @param role 创建者角色
   * @param keyName 这把密钥在后台里的名称
   */
  function remember(key: string, name: string, role: 'super_admin' | 'admin', keyName: string): void {
    state.value = { key, name, role, keyName }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.value))
  }

  /** 清除本浏览器记住的密钥，管理类工具随之全部注销 */
  function clear(): void {
    localStorage.removeItem(STORAGE_KEY)
    state.value = emptyKeyState()
  }

  return { state, load, remember, clear }
}

/**
 * @description 注册全部 WebMCP 工具。公开工具全站每页都挂；管理类 / 超管类工具看本浏览器记住了哪位管理员的密钥
 * @returns 无
 */
export function useWebMcpTools(): void {
  const { state, clear } = useWebMcpKey()

  // 告诉工具定义「发管理类请求时带哪把密钥」。只在浏览器里注入：服务端渲染时不执行工具，且模块级变量是所有请求共用的
  if (import.meta.client) setWebMcpApiKeyProvider(() => state.value.key)

  for (const tool of WEBMCP_PUBLIC_TOOLS) {
    useWebMCP({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      execute: args => tool.execute(args),
    })
  }
  for (const tool of WEBMCP_ADMIN_TOOLS) {
    useWebMCP({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      // 本浏览器记住了密钥才挂；仅超管可用的工具还要求密钥的创建者是超级管理员
      enabled: () => state.value.role !== null && (tool.auth === 'super' ? state.value.role === 'super_admin' : true),
      execute: async (args: Record<string, unknown>) => {
        const res = await tool.execute(args)
        // 服务器说这把密钥已不可用（被删除、创建者被停用）：立刻忘掉它，管理类工具随之注销
        if (state.value.key && isUnauthorized(res)) clear()
        return res
      },
    })
  }
}

/** 工具返回值是不是「未授权」：失败结果里的 error.code 为 UNAUTHORIZED（见 webmcp-tools.ts 的统一返回格式） */
function isUnauthorized(res: { content: Array<{ type: string; text: string }>; isError?: boolean }): boolean {
  if (!res.isError) return false
  try {
    return JSON.parse(res.content[0]?.text ?? '{}')?.error?.code === 'UNAUTHORIZED'
  } catch {
    return false
  }
}
