// @description App 本地文件存储：题库正文、索引、图片都落在 App 私有目录（卸载即删，不占浏览器 localStorage 的 5MB 配额）
// @see ../composables/useAppLibrary.ts（题库索引与导入）、../../capacitor.config.ts
// 两套实现，按运行环境自动选：
//   - 手机（Capacitor 原生）：@capacitor/filesystem 写 Directory.Data（Android 的 files/ 目录），路径相对该目录
//   - 浏览器（开发时在电脑上跑 App 构建）：用 localStorage 模拟一套，键前缀 zhujian.appfs:；只求逻辑一致，不保证容量
// Capacitor 插件用动态 import：网站构建（__APP_BUILD__ 编译为 false）时整段被消除，不会进网站产物。
// 约定：失败不抛异常，返回 Error 实例，调用方用 instanceof Error 判断
// 权限：Directory.Data 是 App 自己的文件目录（Android 上卸载即删），读写都不需要任何存储权限，不用申请。
//       只有 Directory.Documents / ExternalStorage（公共目录）才要权限，这里不用它们。
// 2026-12-30 真机踩坑：Filesystem.writeFile 的 recursive 默认是 false，父目录不存在会直接失败
//       （错误码 OS-PLUG-FILE-0011 Missing parent directory）。第一次写 banks/index.json 时 banks/ 还不存在，
//       于是「新建科目」报「写入本机文件失败」。电脑预览走 localStorage 没有目录的概念，所以预览里发现不了。

/** 路径都相对于 App 私有目录（Android 的 files/），用 / 分隔 */
export interface AppStorage {
  /** 读文本文件；文件不存在返回 null */
  readText(path: string): Promise<string | null | Error>
  /** 写文本文件（父目录不存在会自动建） */
  writeText(path: string, data: string): Promise<void | Error>
  /** 写二进制文件（base64），返回可直接给 <img src> 用的地址 */
  writeBinary(path: string, base64: string): Promise<string | Error>
  /** 删除文件；连同同名「-assets」资源目录（题库图片）一起删 */
  remove(path: string): Promise<void | Error>
  /** 列出目录下一层的条目名（子目录以 / 结尾）；目录不存在返回空数组 */
  list(dir: string): Promise<string[] | Error>
}

const BROWSER_PREFIX = 'zhujian.appfs:'

/** 生成一个不太会重复的本地 id（时间戳 36 进制 + 随机 4 位） */
export function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/** 是否跑在 Capacitor 原生壳里（手机 App）。浏览器里打开 App 构建时为 false */
export function isNativeApp(): boolean {
  if (!__APP_BUILD__) return false
  // 动态 import 的模块在模块加载时解析；这里用全局标记判断，避免每次调用都 await
  // （标记由 app-init 插件在启动时写入）
  return typeof window !== 'undefined' && window.__ZJ_NATIVE__ === true
}

declare global {
  interface Window {
    /** app-init 插件在原生壳里置为 true（见 app/plugins/app-init.client.ts） */
    __ZJ_NATIVE__?: boolean
  }
}

/** 浏览器实现：localStorage 模拟。图片存 data URI（base64），文本原样存 */
const browserStorage: AppStorage = {
  async readText(path: string): Promise<string | Error | null> {
    return localStorage.getItem(BROWSER_PREFIX + path)
  },
  async writeText(path: string, data: string): Promise<void | Error> {
    try {
      localStorage.setItem(BROWSER_PREFIX + path, data)
      return
    } catch {
      return new Error('本机存储空间不足（浏览器预览只有 5MB，请在手机 App 里操作）')
    }
  },
  async writeBinary(path: string, base64: string): Promise<string | Error> {
    const ext = (path.split('.').pop() || 'bin').toLowerCase()
    const mime = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : 'application/octet-stream'
    const dataUri = `data:${mime};base64,${base64}`
    try {
      localStorage.setItem(BROWSER_PREFIX + path, dataUri)
      return dataUri
    } catch {
      return new Error('本机存储空间不足（浏览器预览只有 5MB，请在手机 App 里操作）')
    }
  },
  async remove(path: string): Promise<void | Error> {
    localStorage.removeItem(BROWSER_PREFIX + path)
    // 连带清掉同名资源目录（题库图片放在 <题库id>-assets/ 下）
    removeByPrefix(`${BROWSER_PREFIX}${path}-assets/`)
  },
  async list(dir: string): Promise<string[] | Error> {
    const prefix = BROWSER_PREFIX + dir.replace(/\/$/, '') + '/'
    const out: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith(prefix)) {
        const rest = key.slice(prefix.length)
        // 只列这一层；子目录名以 / 结尾
        out.push(rest.includes('/') ? rest.split('/')[0] + '/' : rest)
      }
    }
    return Array.from(new Set(out))
  },
}

function removeByPrefix(prefix: string): void {
  const keys: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && key.startsWith(prefix)) keys.push(key)
  }
  keys.forEach(k => localStorage.removeItem(k))
}

/** 把插件抛出来的错误变成一句话：带上原因和错误码（真机上看不了控制台，错误只能靠提示文字带出来） */
function describeError(error: unknown): string {
  if (error && typeof error === 'object') {
    const e = error as { message?: unknown; code?: unknown }
    const message = typeof e.message === 'string' ? e.message : ''
    const code = typeof e.code === 'string' ? e.code : ''
    if (message && code) return `${message}（${code}）`
    if (message) return message
  }
  return String(error)
}

/** 取当前环境可用的存储（原生壳 / 浏览器） */
let cached: AppStorage | null = null
export async function getAppStorage(): Promise<AppStorage> {
  if (cached) return cached
  if (!isNativeApp()) {
    cached = browserStorage
    return cached
  }
  const [{ Filesystem, Directory, Encoding }, { Capacitor }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/core'),
  ])
  const base = { directory: Directory.Data }
  // 写文件时补上这一项：父目录不存在时自动建（插件默认是 false，不写的话第一次写 banks/index.json 就会失败）
  const createParents = { recursive: true }
  cached = {
    async readText(path: string) {
      try {
        const res = await Filesystem.readFile({ path, ...base, encoding: Encoding.UTF8 })
        return typeof res.data === 'string' ? res.data : null
      } catch {
        return null // 文件不存在
      }
    },
    async writeText(path: string, data: string) {
      try {
        await Filesystem.writeFile({ path, data, ...base, ...createParents, encoding: Encoding.UTF8 })
        return
      } catch (error) {
        return new Error(`写入本机文件失败：${describeError(error)}`)
      }
    },
    async writeBinary(path: string, base64: string) {
      try {
        await Filesystem.writeFile({ path, data: base64, ...base, ...createParents })
        const { uri } = await Filesystem.getUri({ path, ...base })
        // WebView 里不能直接用 file:// 地址，要换成 Capacitor 本地服务器能提供的地址
        return Capacitor.convertFileSrc(uri)
      } catch (error) {
        return new Error(`写入本机图片失败：${describeError(error)}`)
      }
    },
    async remove(path: string) {
      try {
        await Filesystem.deleteFile({ path, ...base })
      } catch {
        // 不存在当作删成功
      }
      // 连带删掉同名资源目录（题库图片）
      try {
        await Filesystem.rmdir({ path: `${path}-assets`, ...base, recursive: true })
      } catch {
        // 没有资源目录
      }
    },
    async list(dir: string) {
      try {
        const res = await Filesystem.readdir({ path: dir, ...base })
        return res.files.map(f => (typeof f === 'string' ? f : f.name))
      } catch {
        return [] // 目录不存在
      }
    },
  }
  return cached
}
