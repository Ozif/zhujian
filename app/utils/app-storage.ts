// @description App 本地文件存储：题库正文、索引、图片都落在 App 私有目录（卸载即删，不占浏览器 localStorage 的 5MB 配额）
// @see ../composables/useAppLibrary.ts（题库索引与导入）、../../capacitor.config.ts、../../src-tauri/tauri.conf.json
// 三套实现，按运行环境自动选（顺序：桌面壳 → 手机原生壳 → 浏览器）：
//   - 桌面（Tauri 壳，Windows exe，2027-01-02 加）：@tauri-apps/plugin-fs 写 App 数据目录（%APPDATA%\codes.ozif.quiz.desktop），
//     路径相对该目录；图片地址用 Tauri 的资源协议（convertFileSrc），相当于手机版的 Capacitor.convertFileSrc
//   - 手机（Capacitor 原生）：@capacitor/filesystem 写 Directory.Data（Android 的 files/ 目录），路径相对该目录
//   - 浏览器（开发时在电脑上跑 App 构建）：用 localStorage 模拟一套，键前缀 zhujian.appfs:；只求逻辑一致，不保证容量
// Capacitor / Tauri 的包都用动态 import：网站构建（__APP_BUILD__ 编译为 false）时整段被消除，不会进网站产物。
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

/**
 * @description 是否跑在桌面壳（Tauri，Windows exe）里。Tauri 启动时会给页面注入全局标记，官方的 isTauri() 就是查它。
 *   包用动态 import：只在 App 构建里才会走到这里，网站构建不会把 @tauri-apps/api 打进产物
 * @returns 在 Tauri 里为 true；在普通浏览器里、或模块加载失败都为 false（按浏览器处理）
 * @see {@link isNativeApp}（手机原生壳的判断）
 */
export async function isTauriShell(): Promise<boolean> {
  try {
    const { isTauri } = await import('@tauri-apps/api/core')
    return isTauri()
  } catch {
    return false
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

/** base64 转字节数组：Tauri 的 writeFile 只收字节，不收 base64 字符串（手机版的 Capacitor 正好相反） */
function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * @description 桌面壳（Tauri）实现：题库与图片写进 App 数据目录（%APPDATA%\codes.ozif.quiz.desktop），路径相对该目录。
 *   与手机版同一套目录布局（banks/index.json、banks/<题库id>、banks/<题库id>-assets/），见 useAppLibrary.ts 文件头。
 *   各操作失败返回 Error 实例（约定同文件头）；插件本身加载失败会直接抛出，与下面手机版的写法一致
 * @returns 存储对象
 * @see {@link AppStorage}、../../src-tauri/capabilities/default.json（只放行 App 数据目录的读写）
 */
async function createTauriStorage(): Promise<AppStorage> {
  const fs = await import('@tauri-apps/plugin-fs')
  const { appDataDir, join } = await import('@tauri-apps/api/path')
  const { convertFileSrc } = await import('@tauri-apps/api/core')
  const base = { baseDir: fs.BaseDirectory.AppData }
  // App 数据目录的绝对路径：拼图片的资源协议地址时要用
  const root = await appDataDir()

  /** 写文件前把父目录建好：插件的写入不会自动建目录（和 Capacitor 一样，2026-12-30 真机上踩过） */
  async function ensureDir(path: string): Promise<void> {
    const dir = path.split('/').slice(0, -1).join('/')
    if (dir) await fs.mkdir(dir, { ...base, recursive: true })
  }

  return {
    async readText(path: string) {
      try {
        return await fs.readTextFile(path, base)
      } catch {
        return null // 文件不存在
      }
    },
    async writeText(path: string, data: string) {
      try {
        await ensureDir(path)
        await fs.writeTextFile(path, data, base)
        return
      } catch (error) {
        return new Error(`写入本机文件失败：${describeError(error)}`)
      }
    },
    async writeBinary(path: string, base64: string) {
      try {
        await ensureDir(path)
        await fs.writeFile(path, base64ToBytes(base64), base)
        // 给 <img src> 用的地址：资源协议地址（http://asset.localhost/…），重启后依然有效，和手机版的 convertFileSrc 一样
        return convertFileSrc(await join(root, ...path.split('/')))
      } catch (error) {
        return new Error(`写入本机图片失败：${describeError(error)}`)
      }
    },
    async remove(path: string) {
      try {
        await fs.remove(path, base)
      } catch {
        // 不存在当作删成功
      }
      // 连带删掉同名资源目录（题库图片）
      try {
        await fs.remove(`${path}-assets`, { ...base, recursive: true })
      } catch {
        // 没有资源目录
      }
    },
    async list(dir: string) {
      try {
        const entries = await fs.readDir(dir, base)
        return entries.map(e => (e.isDirectory ? `${e.name}/` : e.name))
      } catch {
        return [] // 目录不存在
      }
    },
  }
}

/** 取当前环境可用的存储（桌面壳 / 手机原生壳 / 浏览器） */
let cached: AppStorage | null = null
export async function getAppStorage(): Promise<AppStorage> {
  if (cached) return cached
  if (await isTauriShell()) {
    cached = await createTauriStorage()
    return cached
  }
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
