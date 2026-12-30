// @description App 的服务器列表（用户在「服务器」页添加的每一台：地址 + App 密钥）与跨域请求封装
// @see ../../../server/middleware/app-key.ts（服务端校验规则）、../components/app/ImportBanksModal.vue（从服务器导入）、../pages/app/servers.vue（服务器管理页）
// 列表存在本机 localStorage（zhujian.app.servers）；请求时带 Authorization: Bearer <密钥>，服务端对跨域请求校验它。
// 这是 App 专属模块：只在 __APP_BUILD__ 分支里被调用，网站构建不会用到。
// 约定：失败不抛异常，返回 Error 实例，调用方用 instanceof Error 判断。

export interface AppServer {
  id: string
  /** 显示名（如「学校服务器」） */
  name: string
  /** 站点地址，不带末尾斜杠，如 https://quiz.ozif.codes */
  url: string
  /** App 密钥（与服务端环境变量 NUXT_APP_KEY 相同） */
  key: string
  addedAt: number
}

/** 服务器接口返回的科目（与网站 /api/subjects 一致） */
export interface RemoteSubject {
  code: string
  name: string
  seal: string
  sort: number
  desc: string
  counts: Record<string, { bank_count: number; question_count: number }>
}

/** 服务器接口返回的题库元信息（与网站 /api/banks 列表项一致） */
export interface RemoteBankRow {
  id: string
  subject_code: string
  mode: string
  title: string
  question_count: number
  updated_at: number
}

const STORAGE_KEY = 'zhujian.app.servers'

/** 把用户输入的地址整理成标准形式：去首尾空白与末尾斜杠；没写协议时默认 https */
export function normalizeServerUrl(input: string): string {
  let url = String(input || '').trim()
  if (!url) return ''
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  return url.replace(/\/+$/, '')
}

/** 地址是否合法（http 或 https） */
export function isValidServerUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** 服务器列表（全 App 共享的一份）。用模块级 ref 而不是 useState：App 是纯客户端应用，没有服务端渲染，
 *  而模块级状态在任何地方都能直接用（事件处理器、普通异步函数里也行），不受 Nuxt 上下文限制 */
const servers = ref<AppServer[]>([])
/** 是否已从本机读过（app-init 插件启动时读一次） */
const loaded = ref(false)

export function useAppServers() {

  /** 从本机读入（只读一次） */
  async function load(): Promise<void> {
    if (loaded.value || !import.meta.client) return
    loaded.value = true
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) servers.value = parsed
      }
    } catch {
      // 损坏的数据当作没有
    }
  }

  /** 写回本机（增删改之后调用） */
  function persist(): void {
    if (!import.meta.client) return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(servers.value))
  }

  function add(server: Omit<AppServer, 'id' | 'addedAt'>): AppServer {
    const next: AppServer = { ...server, id: makeLocalId('srv'), addedAt: Date.now() }
    servers.value = [...servers.value, next]
    persist()
    return next
  }

  function update(id: string, patch: Partial<Pick<AppServer, 'name' | 'url' | 'key'>>): void {
    servers.value = servers.value.map(s => (s.id === id ? { ...s, ...patch } : s))
    persist()
  }

  function remove(id: string): void {
    servers.value = servers.value.filter(s => s.id !== id)
    persist()
  }

  const byId = (id: string) => servers.value.find(s => s.id === id) ?? null
  /** 默认服务器（列表第一台）：看版本发布、给站内相对地址补域名这类「随便找一台」的场合用 */
  const primary = computed<AppServer | null>(() => servers.value[0] ?? null)

  return { servers, loaded, load, add, update, remove, byId, primary }
}

/**
 * @description 带密钥请求某台服务器的接口（跨域：服务端 middleware/app-key.ts 会校验 Bearer 密钥）
 * @param server 哪台服务器
 * @param path 以 / 开头的接口路径或资源路径（如 /api/subjects）
 * @returns 响应数据；失败为 Error（中文说明，可直接弹给用户）
 */
export async function appFetch<T>(server: AppServer, path: string): Promise<T | Error> {
  try {
    const res = await fetch(server.url + path, {
      headers: { Authorization: `Bearer ${server.key}`, Accept: 'application/json, text/plain, */*' },
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok) {
      // 跨域被服务端拒绝时 CORS 头是带着的，这里能读到状态码；网络层失败走下面的 catch
      let message = `请求失败（HTTP ${res.status}）`
      try {
        const body = await res.json()
        message = body?.statusMessage || body?.message || message
      } catch {
        // 没有 JSON 响应体
      }
      if (res.status === 401) message = 'App 密钥无效，请核对密钥或联系管理员'
      return new Error(message)
    }
    return (await res.json()) as T
  } catch (error) {
    // AbortSignal 超时是 DOMException，不是 Error
    const isTimeout = error instanceof Error && error.name === 'TimeoutError'
    return new Error(isTimeout ? '连接超时，请检查网络或服务器地址' : '连接失败，请检查网络或服务器地址')
  }
}

/** 拼出一台服务器上某资源的完整地址（图片、下载链接） */
export function remoteAssetUrl(server: AppServer, path: string): string {
  if (/^(https?:)?\/\//i.test(path)) return path
  return server.url + (path.startsWith('/') ? path : '/' + path)
}

/**
 * @description 下载一张图片并转成 base64（不带 data: 前缀），供存储层落盘
 * @returns base64 正文；失败为 Error
 */
export function fetchImageBase64(server: AppServer, url: string): Promise<string | Error> {
  return new Promise((resolve) => {
    fetch(url, { headers: { Authorization: `Bearer ${server.key}` }, signal: AbortSignal.timeout(30000) })
      .then(async (res) => {
        if (!res.ok) {
          resolve(new Error(`图片下载失败（HTTP ${res.status}）`))
          return
        }
        const blob = await res.blob()
        const reader = new FileReader()
        reader.onload = () => {
          const result = String(reader.result || '')
          const comma = result.indexOf(',')
          resolve(comma >= 0 ? result.slice(comma + 1) : '')
        }
        reader.onerror = () => resolve(new Error('图片读取失败'))
        reader.readAsDataURL(blob)
      })
      .catch(() => resolve(new Error('图片下载失败，请检查网络')))
  })
}
