// @description App 本机题库库：科目（存储上就是一个文件夹）+ 题库索引（存在本机文件）、增删改移动、三种来源的导入（服务器 / 本地文件 / 粘贴 JSON）并落盘
// @see ../../utils/app-storage.ts（文件落盘）、./useAppServers.ts（跨域请求与图片下载）、../components/app/ImportBanksModal.vue（导入弹窗）、../pages/app/banks.vue（题库管理页）
// 2026-12-30 用户定：App 以本地为主、远程为辅；题库按「科目」管理（文件夹只是存储上的分组方式，界面上不出现「文件夹」）；
//   导入有三种来源——从服务器 / 选本地文件 / 粘贴 JSON，三种都要选「答题 / 背诵」，都要能挑到具体哪几套。
// 存放布局（都在 App 私有目录下，见 app-storage.ts）：
//   banks/index.json          索引：科目列表 + 每套题库的元信息（标题 / 所属科目 / 模式 / 题数 / 来源）
//   banks/<题库id>            题库正文（与服务器题库 JSON 同结构，图片路径已换成可离线显示的本机地址）
//   banks/<题库id>-assets/    这套题库的图片（没有图片的题库没有这个目录）
// 作答进度沿用网站的 localStorage 键（zhujian.serverProgress.quiz / .recite，按题库 id 分桶）。
// 约定：失败不抛异常，返回 Error 实例，调用方用 instanceof Error 判断。
import type { BankContent } from './useBanks'
import type { AppServer, RemoteBankRow } from './useAppServers'

/** 本机科目。存储上就是一个文件夹（题库按它分组，只记在索引里，不对应真正的目录），界面上叫「科目」 */
export interface AppSubject {
  /** 本机 id，同时是 App 里科目页的路由参数（/quiz/<id>、/recite/<id>） */
  id: string
  /** 科目名称，如「线性代数」 */
  name: string
  /** 印章字（1～2 个字），学习页的科目卡用；没填时显示层取名称首字 */
  seal: string
  /** 一句话简介（可空） */
  desc: string
  createdAt: number
}

/** 索引里的一套题库 */
export interface AppBank {
  /** 本机 id，同时是正文文件名 */
  id: string
  title: string
  /** 所属科目的 id */
  subjectId: string
  mode: 'quiz' | 'recite'
  questionCount: number
  /** 来源：从服务器导入的才有值 */
  serverId: string | null
  /** 服务器上的题库 id（同一台服务器重复导入时靠它识别） */
  serverBankId: string | null
  /** 服务器上这套题库的更新时间（毫秒时间戳） */
  serverUpdatedAt: number | null
  /** 来源：从本地文件导入的才有值（粘贴导入的为 null） */
  fileName: string | null
  importedAt: number
  hasImages: boolean
}

export interface AppLibrary {
  /** 科目列表。键名沿用 folders：已导入的旧索引里就是这个键，换个名字会让旧数据读不出来 */
  folders: AppSubject[]
  banks: AppBank[]
}

/** 导入进度回调的参数 */
export interface ImportProgress {
  /** 当前是第几套（从 1 开始） */
  current: number
  total: number
  /** 正在导入的题库标题 */
  title: string
}

export interface ImportResult {
  /** 成功的题库标题 */
  ok: string[]
  /** 失败的题库：标题 + 原因 */
  failed: Array<{ title: string; message: string }>
}

/** 本地导入（文件 / 粘贴）的一套输入：已经解析并校验通过 */
export interface LocalBankInput {
  /** 题库标题（meta.title） */
  title: string
  content: BankContent
  /** 来源文件名（粘贴导入没有） */
  fileName?: string
}

const INDEX_PATH = 'banks/index.json'
const PROGRESS_KEY: Record<'quiz' | 'recite', string> = { quiz: 'zhujian.serverProgress.quiz', recite: 'zhujian.serverProgress.recite' }

/** 还没有任何科目与题库的空索引 */
function emptyLibrary(): AppLibrary {
  return { folders: [], banks: [] }
}

/**
 * @description 把读出来的索引整理成当前结构，并兼容旧版数据：
 *              旧版的题库自带科目名 / 印章 / 简介（subjectName 等），题库按 folderId 归属文件夹；
 *              新版这些只记在「科目」上，题库记 subjectId。返回整理后的索引，以及是否发生了改动（改动了就写回磁盘）
 */
function normalizeLibrary(parsed: unknown): { library: AppLibrary; changed: boolean } {
  const raw = parsed as Partial<AppLibrary> | null
  const rawFolders: Array<Record<string, unknown>> = Array.isArray(raw?.folders) ? raw.folders as unknown as Array<Record<string, unknown>> : []
  const rawBanks: Array<Record<string, unknown>> = Array.isArray(raw?.banks) ? raw.banks as unknown as Array<Record<string, unknown>> : []

  // ---- 题库：folderId → subjectId；旧版的科目名 / 印章 / 简介 / 科目码不再存 ----
  const banks: AppBank[] = []
  for (const b of rawBanks) {
    if (typeof b.id !== 'string' || !b.id) continue
    let subjectId = typeof b.subjectId === 'string' ? b.subjectId : ''
    if (!subjectId && typeof b.folderId === 'string') subjectId = b.folderId
    banks.push({
      id: b.id,
      title: typeof b.title === 'string' ? b.title : '',
      subjectId,
      mode: b.mode === 'recite' ? 'recite' : 'quiz',
      questionCount: typeof b.questionCount === 'number' ? b.questionCount : 0,
      serverId: typeof b.serverId === 'string' ? b.serverId : null,
      serverBankId: typeof b.serverBankId === 'string' ? b.serverBankId : null,
      serverUpdatedAt: typeof b.serverUpdatedAt === 'number' ? b.serverUpdatedAt : null,
      fileName: typeof b.fileName === 'string' ? b.fileName : null,
      importedAt: typeof b.importedAt === 'number' ? b.importedAt : Date.now(),
      hasImages: b.hasImages === true,
    })
  }

  // ---- 科目：旧版只有名称，印章 / 简介取旧题库带来的值，没有就用名称首字 ----
  const folders: AppSubject[] = []
  for (const f of rawFolders) {
    if (typeof f.id !== 'string' || !f.id) continue
    const name = typeof f.name === 'string' ? f.name : ''
    const legacy = rawBanks.find(x => x.folderId === f.id && typeof x.subjectSeal === 'string' && x.subjectSeal)
    const legacySeal = typeof legacy?.subjectSeal === 'string' ? legacy.subjectSeal : ''
    const legacyDesc = typeof legacy?.subjectDesc === 'string' ? legacy.subjectDesc : ''
    folders.push({
      id: f.id,
      name,
      seal: typeof f.seal === 'string' && f.seal ? f.seal : (legacySeal || name.slice(0, 1)),
      desc: typeof f.desc === 'string' ? f.desc : legacyDesc,
      createdAt: typeof f.createdAt === 'number' ? f.createdAt : Date.now(),
    })
  }

  // ---- 没有所属科目（或科目已不存在）的题库不能丢：归进一个兜底科目「未分类」 ----
  const knownIds = new Set(folders.map(f => f.id))
  const orphans = banks.filter(b => !knownIds.has(b.subjectId))
  if (orphans.length > 0) {
    folders.push({ id: makeLocalId('dir'), name: '未分类', seal: '未', desc: '', createdAt: Date.now() })
    const fallbackId = folders[folders.length - 1].id
    for (const b of orphans) b.subjectId = fallbackId
  }

  const library: AppLibrary = { folders, banks }
  return { library, changed: JSON.stringify(library) !== JSON.stringify(raw) }
}

/** 本机题库索引（全 App 共享的一份）。用模块级 ref 而不是 useState：App 是纯客户端应用，没有服务端渲染，
 *  而模块级状态在任何地方都能直接用（事件处理器、普通异步函数里也行），不受 Nuxt 上下文限制 */
const library = ref<AppLibrary>(emptyLibrary())
/** 是否已从本机读入（app-init 插件启动时读一次） */
const ready = ref(false)
/** 正文的小缓存：同一次使用里来回切同一套题库不用反复读文件解析（最多留 6 套） */
const contentCache = new Map<string, BankContent>()

export function useAppLibrary() {

  /** 从本机读入索引（只读一次） */
  async function load(): Promise<void> {
    if (ready.value || !import.meta.client) return
    ready.value = true
    const storage = await getAppStorage()
    const raw = await storage.readText(INDEX_PATH)
    if (raw instanceof Error || raw === null) return
    try {
      const parsed = JSON.parse(raw)
      const normalized = normalizeLibrary(parsed)
      library.value = normalized.library
      // 旧版数据整理过（或兜底科目补过）：写回磁盘，下次就不用再整理
      if (normalized.changed) await storage.writeText(INDEX_PATH, JSON.stringify(library.value))
    } catch {
      // 索引损坏当作空库（不覆盖原文件，留给人工处理）
    }
  }

  /** 索引写回本机（每次增删改之后调用） */
  async function persist(): Promise<void | Error> {
    const storage = await getAppStorage()
    return storage.writeText(INDEX_PATH, JSON.stringify(library.value))
  }

  /**
   * @description 换上新索引并写回本机；写盘失败就把内存恢复成改之前的样子
   * @param next 改完之后的新索引
   * @returns 写盘失败时为 Error（此时内存已经恢复原样，界面上不会出现「没存上却显示出来了」的东西）
   *
   * 2026-12-30 真机：新建科目时写盘失败，但科目已经显示在列表里了（原来是先改内存、再写盘、失败不回滚）。
   * 所有改索引的操作都走这里，保证「界面上看到的 = 磁盘上的」。
   */
  async function commit(next: AppLibrary): Promise<void | Error> {
    const before = library.value
    library.value = next
    const saved = await persist()
    if (saved instanceof Error) {
      library.value = before
      return saved
    }
  }

  const bankById = (id: string) => library.value.banks.find(b => b.id === id) ?? null
  const subjectById = (id: string) => library.value.folders.find(f => f.id === id) ?? null
  /** 按名称找科目（远程导入时用服务器科目的名字对本机的科目；不同服务器的同一科目归到一起） */
  const subjectByName = (name: string) => library.value.folders.find(f => f.name === name) ?? null

  /**
   * @description 读一套题库的正文（优先内存缓存）
   * @returns 题库正文；题库不存在或文件损坏为 Error
   */
  async function readBank(id: string): Promise<BankContent | Error> {
    const cached = contentCache.get(id)
    if (cached) return cached
    const storage = await getAppStorage()
    const raw = await storage.readText(`banks/${id}`)
    if (raw instanceof Error) return raw
    if (raw === null) return new Error('题库文件不存在，可能已被删除')
    try {
      const parsed = JSON.parse(raw) as BankContent
      if (!parsed || !Array.isArray(parsed.questions)) return new Error('题库文件已损坏')
      // 最多留 6 套：淘汰最早进去的
      if (contentCache.size >= 6) {
        const first = contentCache.keys().next().value
        if (first) contentCache.delete(first)
      }
      contentCache.set(id, parsed)
      return parsed
    } catch {
      return new Error('题库文件已损坏')
    }
  }

  // ---------------- 科目 ----------------

  /** 科目名称 / 印章的合法性检查；不合法返回 Error */
  function checkSubjectInput(name: string, seal: string, exceptId: string): Error | null {
    const trimmed = name.trim()
    if (!trimmed) return new Error('科目名称不能为空')
    if (trimmed.length > 20) return new Error('科目名称最多 20 个字')
    if (seal.length > 2) return new Error('印章字最多 2 个字')
    if (library.value.folders.some(f => f.id !== exceptId && f.name === trimmed)) return new Error(`已经有叫「${trimmed}」的科目了`)
    return null
  }

  /** 印章字没填时取名称的第一个字 */
  const sealOf = (name: string, seal: string) => seal.trim() || name.trim().slice(0, 1) || '科'

  /** 新建科目；名称为空或重名、印章字超长返回 Error */
  async function createSubject(input: { name: string; seal?: string; desc?: string }): Promise<AppSubject | Error> {
    const name = input.name.trim()
    const seal = (input.seal ?? '').trim()
    const invalid = checkSubjectInput(name, seal, '')
    if (invalid) return invalid
    const subject: AppSubject = {
      id: makeLocalId('dir'),
      name,
      seal: sealOf(name, seal),
      desc: (input.desc ?? '').trim(),
      createdAt: Date.now(),
    }
    const saved = await commit({ ...library.value, folders: [...library.value.folders, subject] })
    if (saved instanceof Error) return saved
    return subject
  }

  /** 编辑科目（名称 / 印章 / 简介） */
  async function updateSubject(id: string, patch: { name: string; seal: string; desc: string }): Promise<void | Error> {
    if (!subjectById(id)) return new Error('科目不存在')
    const name = patch.name.trim()
    const seal = patch.seal.trim()
    const invalid = checkSubjectInput(name, seal, id)
    if (invalid) return invalid
    return commit({
      ...library.value,
      folders: library.value.folders.map(f => (f.id === id ? { ...f, name, seal: sealOf(name, seal), desc: patch.desc.trim() } : f)),
    })
  }

  /**
   * @description 删除科目：连同它下面的全部题库（索引项 + 内存缓存 + 作答进度 + 正文文件与图片目录）一起删
   * @param id 科目 id
   * @returns 写索引失败时为 Error，此时什么都没动（科目、题库、文件都还在）
   *
   * 2026-12-30 用户定：里面还有题库也允许直接删——确认框里写明会删几套、不可恢复即可，一个个删题库太麻烦。
   * 顺序同样是「先改索引、后删文件」：索引写不回去就整体不动，不会留下「科目没了、题库文件还在」。
   */
  async function deleteSubject(id: string): Promise<void | Error> {
    if (!subjectById(id)) return new Error('科目不存在')
    const removed = library.value.banks.filter(b => b.subjectId === id)
    const next: AppLibrary = {
      folders: library.value.folders.filter(f => f.id !== id),
      banks: library.value.banks.filter(b => b.subjectId !== id),
    }
    const saved = await commit(next)
    if (saved instanceof Error) return saved
    const storage = await getAppStorage()
    for (const bank of removed) {
      contentCache.delete(bank.id)
      clearProgress(bank.id)
      await storage.remove(`banks/${bank.id}`)
    }
  }

  // ---------------- 题库 ----------------

  /** 把一套题库移到另一个科目（只改索引，不动文件） */
  async function moveBank(bankId: string, subjectId: string): Promise<void | Error> {
    if (!subjectById(subjectId)) return new Error('目标科目不存在')
    return commit({ ...library.value, banks: library.value.banks.map(b => (b.id === bankId ? { ...b, subjectId } : b)) })
  }

  /** 清掉一套题库的作答进度（删除题库时调用） */
  function clearProgress(bankId: string): void {
    if (!import.meta.client) return
    for (const key of Object.values(PROGRESS_KEY)) {
      try {
        const raw = localStorage.getItem(key)
        if (!raw) continue
        const all = JSON.parse(raw)
        if (all && typeof all === 'object' && bankId in all) {
          delete all[bankId]
          localStorage.setItem(key, JSON.stringify(all))
        }
      } catch {
        // 损坏的进度当作没有
      }
    }
  }

  /**
   * @description 删除一套题库：索引项 + 内存缓存 + 作答进度 + 正文文件与图片目录
   * @returns 写索引失败时为 Error，此时什么都没动（文件还在、列表里还在）
   *
   * 顺序是「先改索引、后删文件」：改索引失败就整体不动，不会出现文件没了、列表里还留着一个打不开的题库。
   * 反过来（索引已删、文件删失败）只是留一个没人引用的孤儿文件，不影响使用。
   */
  async function deleteBank(bankId: string): Promise<void | Error> {
    const saved = await commit({ ...library.value, banks: library.value.banks.filter(b => b.id !== bankId) })
    if (saved instanceof Error) return saved
    contentCache.delete(bankId)
    clearProgress(bankId)
    const storage = await getAppStorage()
    const removed = await storage.remove(`banks/${bankId}`)
    if (removed instanceof Error) return new Error(`已从列表移除，但本机文件没删掉：${removed.message}`)
  }

  /** 正文写进 banks/<题库id>，并让内存缓存失效（服务器导入与本地导入共用） */
  async function writeBankFile(bankId: string, content: BankContent): Promise<void | Error> {
    const storage = await getAppStorage()
    const written = await storage.writeText(`banks/${bankId}`, JSON.stringify(content))
    if (written instanceof Error) return written
    contentCache.delete(bankId)
  }

  /**
   * @description 把一条题库元信息放进索引并写回（覆盖导入时沿用原 id，所以先滤掉同 id 的旧条目）
   * @param meta 题库的元信息
   * @param isNew 是不是新导入的（不是覆盖旧的）。是的话写索引失败要把刚写进去的正文文件也删掉，不留孤儿文件
   * @returns 写索引失败时为 Error
   */
  async function putBankMeta(meta: AppBank, isNew: boolean): Promise<void | Error> {
    const saved = await commit({ ...library.value, banks: [...library.value.banks.filter(b => b.id !== meta.id), meta] })
    if (saved instanceof Error && isNew) {
      const storage = await getAppStorage()
      await storage.remove(`banks/${meta.id}`)
    }
    return saved
  }

  /** 题库里是否带图（三个图片字段任意一个非空就算） */
  function hasAnyImage(content: BankContent): boolean {
    for (const q of content.questions) {
      if ((q.titleImg && q.titleImg.length > 0) || (q.answerImg && q.answerImg.length > 0) || (q.analysisImg && q.analysisImg.length > 0)) return true
    }
    return false
  }

  /**
   * @description 从服务器导入题库到本机的某个科目
   * @param server 来源服务器
   * @param rows 要导入的题库（服务器 /api/banks 的列表项）
   * @param subjectId 放到哪个科目
   * @param onProgress 进度回调（每开始导入一套调用一次）
   * @returns 成功与失败的清单（单套失败不影响其它套）
   *
   * 同一台服务器上同一套题库重复导入 = 覆盖更新：沿用原来的本机 id（作答进度按 id 存，换了 id 进度就没了），
   * 所属科目以这次选的为准。图片本地化：服务器题库里的站内图片逐张下载到 banks/<id>-assets/，
   * 正文里的路径换成可直接给 <img> 用的本机地址；第三方图床的完整 http 地址原样保留（需要联网）。
   */
  async function importFromServer(
    server: AppServer,
    rows: RemoteBankRow[],
    subjectId: string,
    onProgress?: (progress: ImportProgress) => void,
  ): Promise<ImportResult> {
    const result: ImportResult = { ok: [], failed: [] }
    if (!subjectById(subjectId)) {
      return { ok: [], failed: rows.map(row => ({ title: row.title, message: '目标科目不存在' })) }
    }
    const storage = await getAppStorage()
    const list = rows ?? []
    for (let i = 0; i < list.length; i++) {
      const row = list[i]
      if (onProgress) onProgress({ current: i + 1, total: list.length, title: row.title })
      try {
        const content = await appFetch<BankContent>(server, `/api/banks/${encodeURIComponent(row.id)}`)
        if (content instanceof Error) throw new Error(content.message)
        if (!content || !Array.isArray(content.questions)) throw new Error('题库内容不完整')

        // 重复导入：沿用旧 id（进度按 id 存，换 id 进度就没了）
        const existing = library.value.banks.find(b => b.serverId === server.id && b.serverBankId === row.id)
        const bankId = existing?.id ?? makeLocalId('bank')

        // 图片本地化：把每道题的三个图片字段里的站内地址换成下载好的本机地址
        const images = new Map<string, string>()
        let imageIndex = 0
        for (const question of content.questions) {
          for (const field of ['titleImg', 'answerImg', 'analysisImg'] as const) {
            const paths = question[field]
            if (!paths || !paths.length) continue
            for (let n = 0; n < paths.length; n++) {
              const p = paths[n]
              if (typeof p !== 'string' || !p) continue
              // 第三方图床的完整地址原样保留
              if (/^https?:\/\//i.test(p)) continue
              let local = images.get(p)
              if (!local) {
                const remote = remoteAssetUrl(server, mediaPath(row.id, p))
                const base64 = await fetchImageBase64(server, remote)
                if (base64 instanceof Error) throw new Error(`题图下载失败：${base64.message}`)
                const ext = (remote.split('?')[0].split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'
                imageIndex += 1
                const written = await storage.writeBinary(`banks/${bankId}-assets/${imageIndex}.${ext}`, base64)
                if (written instanceof Error) throw new Error(written.message)
                local = written
                images.set(p, local)
              }
              paths[n] = local
            }
          }
        }

        const writtenFile = await writeBankFile(bankId, content)
        if (writtenFile instanceof Error) throw new Error(writtenFile.message)

        const meta: AppBank = {
          id: bankId,
          title: content.meta?.title || row.title,
          subjectId,
          mode: row.mode === 'recite' ? 'recite' : 'quiz',
          questionCount: content.questions.length,
          serverId: server.id,
          serverBankId: row.id,
          serverUpdatedAt: row.updated_at,
          fileName: null,
          importedAt: Date.now(),
          hasImages: hasAnyImage(content),
        }
        const saved = await putBankMeta(meta, !existing)
        if (saved instanceof Error) throw new Error(saved.message)
        result.ok.push(meta.title)
      } catch (error) {
        result.failed.push({ title: row.title, message: error instanceof Error ? error.message : '导入失败' })
      }
    }
    return result
  }

  /**
   * @description 从本地文件或粘贴的 JSON 导入题库（不依赖任何服务器）
   * @param items 已经解析并校验通过的题库
   * @param mode 答题还是背诵（题库 JSON 本身不带这个信息，由用户选）
   * @param subjectId 放到哪个科目
   * @returns 成功与失败的清单（单套失败不影响其它套）
   *
   * 同一科目、同一类型下已经有同名题库 = 覆盖更新（沿用原来的本机 id，进度保留）。
   * 题库 JSON 里的图片地址原样保留：站内相对路径没有服务器可下载，显示不出来；data: 地址与第三方图床的完整地址可以显示。
   */
  async function importLocal(items: LocalBankInput[], mode: 'quiz' | 'recite', subjectId: string): Promise<ImportResult> {
    const result: ImportResult = { ok: [], failed: [] }
    if (!subjectById(subjectId)) {
      return { ok: [], failed: items.map(item => ({ title: item.title, message: '目标科目不存在' })) }
    }
    const list = items ?? []
    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      try {
        if (!item.content || !Array.isArray(item.content.questions) || item.content.questions.length === 0) throw new Error('题库里没有题目')
        const title = (item.content.meta?.title || item.title || '').trim()
        if (!title) throw new Error('缺少题库标题（meta.title）')

        // 同科目同类型的同名题库视为同一套：覆盖更新，沿用原 id
        const existing = library.value.banks.find(b => b.subjectId === subjectId && b.mode === mode && b.title === title)
        const bankId = existing?.id ?? makeLocalId('bank')

        const writtenFile = await writeBankFile(bankId, item.content)
        if (writtenFile instanceof Error) throw new Error(writtenFile.message)

        const meta: AppBank = {
          id: bankId,
          title,
          subjectId,
          mode,
          questionCount: item.content.questions.length,
          serverId: null,
          serverBankId: null,
          serverUpdatedAt: null,
          fileName: item.fileName ?? null,
          importedAt: Date.now(),
          hasImages: hasAnyImage(item.content),
        }
        const saved = await putBankMeta(meta, !existing)
        if (saved instanceof Error) throw new Error(saved.message)
        result.ok.push(title)
      } catch (error) {
        result.failed.push({ title: item.title || item.fileName || '未命名题库', message: error instanceof Error ? error.message : '导入失败' })
      }
    }
    return result
  }

  return {
    library,
    ready,
    load,
    bankById,
    subjectById,
    subjectByName,
    readBank,
    createSubject,
    updateSubject,
    deleteSubject,
    moveBank,
    deleteBank,
    importFromServer,
    importLocal,
  }
}

/** 站内图片的服务器地址（与 QuestionCard 的 mediaSrc 同一规则：相对路径 → /api/media/{题库id}/{路径}） */
function mediaPath(serverBankId: string, p: string): string {
  if (p.startsWith('/')) return p
  return `/api/media/${encodeURIComponent(serverBankId)}/${p.split('/').map(encodeURIComponent).join('/')}`
}
