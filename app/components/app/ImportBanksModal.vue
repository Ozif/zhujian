<script setup lang="ts">
// @description 导入题库弹窗（仅 App）：菜单栏三选一——从服务器 / 选本地文件 / 粘贴 JSON；三种都要选「答题 / 背诵」、都能挑到具体哪几套、都选放进哪个科目（可当场新建）
// @see ../../../composables/useAppLibrary.ts（落盘与索引）、useAppServers.ts（跨域请求）、../../../pages/app/banks.vue（题库管理页）、../../../../shared/utils/bank-validate.ts（本地校验器）
// 2026-12-30 用户定：导入不只远程，还可以选本地文件或粘贴 JSON；按「科目」管理而不是文件夹；要能多选；要区分答题 / 背诵。
//   从服务器导入时先列科目：点「整科下载」= 直接在本机建同名科目（已有同名就用它）并把该科全部题库下载进去；
//   点进某个科目才列题库、勾选具体哪几套，这时要选「放到哪个科目」。
// 约定：解析 / 校验的错误逐条展示在对应那一项下面，不抛异常；导入进行中不能关弹窗。
import type { BankContent } from '~/composables/useBanks'
import type { AppServer, RemoteBankRow, RemoteSubject } from '~/composables/useAppServers'
import type { ImportProgress, ImportResult, LocalBankInput } from '~/composables/useAppLibrary'
import { validateBankPayload } from '../../../shared/utils/bank-validate'
// 示例格式（2026-12-30 用户要求换成旧站的「示例题库」）：按题库类型给答题版或背诵版。
// 这里用普通的 JSON 导入再格式化成文本显示，不用 Vite 的 ?raw——?raw 在 Nitro 的服务端打包里不被识别，网站构建会报错（踩过）
import quizSample from '../../../shared/samples/bank-quiz.json'
import reciteSample from '../../../shared/samples/bank-recite.json'

// initialMode：题库类型默认选哪个；initialSubject：「放到哪个科目」默认选哪个（题库管理页从某个科目里点导入时传）
const props = defineProps<{ initialMode?: 'quiz' | 'recite'; initialSubject?: string }>()

const open = defineModel<boolean>('open', { default: false })
const toast = useToast()
const { servers, byId } = useAppServers()
const { library, subjectById, subjectByName, createSubject, importFromServer, importLocal } = useAppLibrary()

// ---- 三种来源（菜单栏）----
type Source = 'server' | 'file' | 'paste'
const SOURCES: Array<{ key: Source; label: string }> = [
  { key: 'server', label: '从服务器' },
  { key: 'file', label: '本地文件' },
  { key: 'paste', label: '粘贴 JSON' },
]
const source = ref<Source>('server')

// ---- 题库类型：三种来源共用，题库 JSON 本身不带这个信息，必须由用户选 ----
const mode = ref<'quiz' | 'recite'>(props.initialMode === 'recite' ? 'recite' : 'quiz')
const modeLabel = computed(() => (mode.value === 'quiz' ? '答题' : '背诵'))

// ---- 放到哪个科目：从服务器点进科目选题库时、本地文件、粘贴 这三种情况要选；「整科下载」不用选（自动建同名科目）----
// 特殊值：'__auto__' = 按服务器科目的名称 / 印章 / 简介自动新建（只有「从服务器」且本机没有同名科目时出现）
//         '__new__'  = 手动输入名称新建
const AUTO_SUBJECT = '__auto__'
const NEW_SUBJECT = '__new__'
const subjectId = ref('')
const newSubjectName = ref('')
const newSubjectSeal = ref('')

/** 某个科目下现在有几套题库（下拉选项里显示） */
function subjectBankCount(id: string): number {
  return library.value.banks.filter(b => b.subjectId === id).length
}

// ---- 通用状态 ----
const errors = ref<string[]>([])
const step = ref<'pick' | 'importing' | 'done'>('pick')
const result = ref<ImportResult | null>(null)
const progress = ref<ImportProgress | null>(null)

// ================= 从服务器 =================
// 两级：先列服务器的科目（subjects）；点进某个科目才列题库（banks）
const serverId = ref('')
const level = ref<'subjects' | 'banks'>('subjects')
const subjectCode = ref('')
const remoteSubjects = ref<RemoteSubject[]>([])
const remoteBanks = ref<RemoteBankRow[]>([])
const loadingSubjects = ref(false)
const loadingBanks = ref(false)
const picked = ref<string[]>([])
// 请求序号：快速切换服务器 / 科目时，旧请求晚到会被丢弃
let subjectSeq = 0
let bankSeq = 0

const server = computed<AppServer | null>(() => byId(serverId.value))
// 只列当前类型下有题库的科目
const visibleSubjects = computed(() => remoteSubjects.value.filter(s => (s.counts[mode.value]?.bank_count ?? 0) > 0))
const subject = computed<RemoteSubject | null>(() => remoteSubjects.value.find(s => s.code === subjectCode.value) ?? null)
const isImported = (row: RemoteBankRow) => library.value.banks.some(b => b.serverId === serverId.value && b.serverBankId === row.id)
const pickedRows = computed(() => remoteBanks.value.filter(b => picked.value.includes(b.id)))

/** 「自动新建科目」那个选项：点进的服务器科目在本机没有同名科目时才出现 */
const autoOption = computed(() => {
  const sub = subject.value
  if (source.value !== 'server' || !sub) return null
  if (subjectByName(sub.name)) return null
  return { label: `新建科目「${sub.name}」（印章「${sub.seal}」）` }
})

/** 需不需要显示「放到哪个科目」：整科下载自动建科目，不选 */
const showSubjectPick = computed(() => source.value !== 'server' || level.value === 'banks')

/** 从当前选中的服务器拉科目列表：回到科目那一级、清掉之前的勾选，再发请求。
 *  换服务器和重新打开弹窗都走这里——只靠 watch(serverId) 的话，第二次打开时服务器还是同一台、
 *  值没变就不会触发，科目列表会一直空着 */
async function loadRemoteSubjects() {
  const seq = ++subjectSeq
  level.value = 'subjects'
  subjectCode.value = ''
  remoteBanks.value = []
  picked.value = []
  remoteSubjects.value = []
  // 先清掉加载态：没有服务器时直接返回，别让上一次的「加载中」留在这
  loadingSubjects.value = false
  const s = byId(serverId.value)
  if (!s) return
  loadingSubjects.value = true
  const list = await appFetch<RemoteSubject[]>(s, '/api/subjects')
  if (seq !== subjectSeq) return
  loadingSubjects.value = false
  if (list instanceof Error) {
    errors.value = [`连不上「${s.name}」：${list.message}`]
    return
  }
  remoteSubjects.value = Array.isArray(list) ? list : []
}

// 换服务器：重取科目
watch(serverId, () => {
  loadRemoteSubjects()
})

// 切类型：回到科目列表（每个科目下有哪些题库随类型变）
watch(mode, () => {
  level.value = 'subjects'
  subjectCode.value = ''
  remoteBanks.value = []
  picked.value = []
})

/** 点进某个科目：列它的题库 */
function enterSubject(code: string) {
  subjectCode.value = code
  level.value = 'banks'
}

// 点进的科目定了：题库列表重取
watch(subjectCode, async (code) => {
  const seq = ++bankSeq
  remoteBanks.value = []
  picked.value = []
  const s = server.value
  if (!code || !s) return
  loadingBanks.value = true
  const list = await appFetch<RemoteBankRow[]>(s, `/api/banks?subject=${encodeURIComponent(code)}&mode=${mode.value}`)
  if (seq !== bankSeq) return
  loadingBanks.value = false
  if (list instanceof Error) {
    errors.value = [`题库列表拉取失败：${list.message}`]
    return
  }
  remoteBanks.value = Array.isArray(list) ? list : []
})

// 点进的科目变了，「放到哪个科目」跟着对上：本机有同名科目就选它，没有就选「自动新建」
// （不同服务器的同一个科目，这样都会归到本机的同一个科目下）
watch(subject, (sub) => {
  if (source.value !== 'server' || !sub) return
  const local = subjectByName(sub.name)
  subjectId.value = local ? local.id : AUTO_SUBJECT
})

function toggleAll() {
  picked.value = picked.value.length === remoteBanks.value.length ? [] : remoteBanks.value.map(b => b.id)
}

/** 整科下载：把服务器这个科目下当前类型的全部题库下载进本机的同名科目（没有就按服务器的科目新建） */
async function startWholeSubject(sub: RemoteSubject) {
  const s = server.value
  if (!s) return
  errors.value = []
  step.value = 'importing'
  progress.value = { current: 0, total: sub.counts[mode.value]?.bank_count ?? 0, title: '' }

  const rows = await appFetch<RemoteBankRow[]>(s, `/api/banks?subject=${encodeURIComponent(sub.code)}&mode=${mode.value}`)
  if (rows instanceof Error || !Array.isArray(rows)) {
    errors.value = [`题库列表拉取失败：${rows instanceof Error ? rows.message : '返回的不是列表'}`]
    step.value = 'pick'
    return
  }
  if (!rows.length) {
    errors.value = [`「${sub.name}」下没有${modeLabel.value}题库`]
    step.value = 'pick'
    return
  }

  // 目标科目：本机有同名的就用它，没有就新建（印章 / 简介一起带过来）
  let target = subjectByName(sub.name)
  if (!target) {
    const created = await createSubject({ name: sub.name, seal: sub.seal, desc: sub.desc })
    if (created instanceof Error) {
      errors.value = [`新建科目失败：${created.message}`]
      step.value = 'pick'
      return
    }
    target = created
  }

  const summary = await importFromServer(s, rows, target.id, (p) => { progress.value = p })
  result.value = summary
  step.value = 'done'
  subjectId.value = target.id
  if (summary.failed.length === 0) toast.push(`已把 ${summary.ok.length} 套题库导入科目「${target.name}」`, 'ok')
}

// ================= 本地文件（可多选） =================
/** 单个文件的上限，超过的不读取（防止一个大文件把页面卡死） */
const MAX_FILE_BYTES = 15 * 1024 * 1024

/** 选进来的一份题库（文件或粘贴）解析之后的样子 */
interface LocalItem {
  /** 唯一键（勾选用）：文件名 + 大小 + 修改时间 */
  key: string
  fileName: string
  /** 解析出的题库标题（meta.title）；解析失败为空 */
  title: string
  questionCount: number
  content: BankContent | null
  errors: string[]
}

const fileInput = ref<HTMLInputElement | null>(null)
const localItems = ref<LocalItem[]>([])
const localPicked = ref<string[]>([])
const validLocalPicked = computed(() => localItems.value.filter(i => !i.errors.length && localPicked.value.includes(i.key)))
const allLocalPicked = computed(() => localItems.value.length > 0 && validLocalPicked.value.length === localItems.value.filter(i => !i.errors.length).length)

function pickFiles() {
  fileInput.value?.click()
}

/** 本机这个科目、这个类型下是不是已经有同名题库（再导入会覆盖更新） */
function localExists(item: LocalItem): boolean {
  if (!item.title || !subjectById(subjectId.value)) return false
  return library.value.banks.some(b => b.subjectId === subjectId.value && b.mode === mode.value && b.title === item.title)
}

/** 一段文本 → 题库：先 JSON.parse，再用与服务端相同的校验器检查结构（不依赖任何服务器） */
function parseBankText(text: string): { content: BankContent | null; errors: string[] } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { content: null, errors: ['不是合法的 JSON'] }
  }
  const checked = validateBankPayload(parsed)
  if (!checked.ok) return { content: null, errors: checked.errors }
  return { content: parsed as BankContent, errors: [] }
}

async function parseFile(file: File, key: string): Promise<LocalItem> {
  const item: LocalItem = { key, fileName: file.name, title: '', questionCount: 0, content: null, errors: [] }
  if (file.size > MAX_FILE_BYTES) {
    item.errors = ['文件过大（超过 15MB）']
    return item
  }
  let text: string
  try {
    text = await file.text()
  } catch {
    item.errors = ['文件读取失败']
    return item
  }
  const parsed = parseBankText(text)
  item.errors = parsed.errors
  item.content = parsed.content
  item.title = parsed.content?.meta?.title ?? ''
  item.questionCount = parsed.content?.questions.length ?? 0
  return item
}

async function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  // 清空 input，下次选同一个文件才会触发 change
  input.value = ''
  if (!files.length) return
  const known = new Set(localItems.value.map(i => i.key))
  const added: LocalItem[] = []
  for (const file of files) {
    const key = `${file.name}|${file.size}|${file.lastModified}`
    if (known.has(key)) continue
    known.add(key)
    added.push(await parseFile(file, key))
  }
  // 再次选择是追加，不是替换；新加进来且合法的默认勾上
  localItems.value = [...localItems.value, ...added]
  localPicked.value = [...localPicked.value, ...added.filter(i => !i.errors.length).map(i => i.key)]
}

function toggleAllLocal() {
  const validKeys = localItems.value.filter(i => !i.errors.length).map(i => i.key)
  localPicked.value = allLocalPicked.value ? [] : validKeys
}

function clearLocal() {
  localItems.value = []
  localPicked.value = []
}

// ================= 粘贴 JSON =================
const pasteText = ref('')
const pasteItem = ref<LocalItem | null>(null)
const pasteChecked = ref(false)
const showSample = ref(false)

/** 当前类型对应的示例题库文本（答题版含单选 / 多选 / 填空 / 简答、图片、代码、公式；背诵版只有简答题）。来源与说明见 shared/samples/README.md */
const sampleText = computed(() => JSON.stringify(mode.value === 'recite' ? reciteSample : quizSample, null, 2))

function parsePaste() {
  const text = pasteText.value.trim()
  pasteChecked.value = false
  if (!text) {
    pasteItem.value = null
    return
  }
  const parsed = parseBankText(text)
  pasteItem.value = {
    key: 'paste',
    fileName: '',
    title: parsed.content?.meta?.title ?? '',
    questionCount: parsed.content?.questions.length ?? 0,
    content: parsed.content,
    errors: parsed.errors,
  }
  pasteChecked.value = !parsed.errors.length
}

// 文本改了之后，之前的结果就不算数了，要重新解析
watch(pasteText, () => {
  pasteItem.value = null
  pasteChecked.value = false
})

async function copySample() {
  await navigator.clipboard.writeText(sampleText.value).catch(() => null)
  toast.push('示例已复制', 'ok')
}

// ================= 公共：科目选择的修正、打开时重置、导入 =================

/** 当前选中的科目是不是已经不可用（比如被删了、或切换了来源后「自动新建」不再出现）：换成第一个科目，没有科目就选「新建」 */
function fixSubjectSelection() {
  const isExisting = library.value.folders.some(f => f.id === subjectId.value)
  if (isExisting || subjectId.value === NEW_SUBJECT) return
  if (subjectId.value === AUTO_SUBJECT && autoOption.value) return
  subjectId.value = library.value.folders[0]?.id ?? NEW_SUBJECT
}

watch([source, level, library], fixSubjectSelection)

/** 每次打开都从头开始 */
watch(open, (v) => {
  if (!v) return
  source.value = servers.value.length ? 'server' : 'file'
  mode.value = props.initialMode === 'recite' ? 'recite' : 'quiz'
  errors.value = []
  step.value = 'pick'
  result.value = null
  // 「放到哪个科目」的默认值：外面指定了（从某个科目里点导入）就用它，没指定就用第一个科目，一个科目都没有就选「新建」
  let presetSubject = library.value.folders[0]?.id ?? NEW_SUBJECT
  if (props.initialSubject && library.value.folders.some(f => f.id === props.initialSubject)) presetSubject = props.initialSubject
  subjectId.value = presetSubject
  newSubjectName.value = ''
  newSubjectSeal.value = ''
  // 服务器那一栏。只有一台服务器时默认选中它。服务器没换过（还是上次那一台）时 watch(serverId) 不会触发，
  // 所以这里要主动拉一次科目；换了服务器就交给 watch 去拉，免得请求发两遍
  const firstServerId = servers.value.length === 1 ? servers.value[0].id : ''
  if (serverId.value === firstServerId) {
    loadRemoteSubjects()
  } else {
    serverId.value = firstServerId
  }
  // 本地文件
  localItems.value = []
  localPicked.value = []
  // 粘贴
  pasteText.value = ''
  pasteItem.value = null
  pasteChecked.value = false
  showSample.value = false
})

/** 当前来源下一共勾了几套（导入按钮的数字与禁用条件）。服务器的科目列表那一级不选题库，恒为 0（用「整科下载」按钮） */
const pickCount = computed(() => {
  if (source.value === 'server') return level.value === 'banks' ? pickedRows.value.length : 0
  if (source.value === 'file') return validLocalPicked.value.length
  return pasteItem.value && !pasteItem.value.errors.length && pasteChecked.value ? 1 : 0
})

/** 目标科目是否已选好：现有科目 / 自动新建（服务器的科目已选）/ 手动新建且填了名称 */
const subjectReady = computed(() => {
  if (library.value.folders.some(f => f.id === subjectId.value)) return true
  if (subjectId.value === AUTO_SUBJECT) return !!autoOption.value
  if (subjectId.value === NEW_SUBJECT) return !!newSubjectName.value.trim()
  return false
})

/** 导入按钮能不能点：选好了科目，并且（勾了题库，或者粘贴页里已经有文本——点下去会先自动解析） */
const canImport = computed(() => {
  if (step.value !== 'pick' || !subjectReady.value) return false
  if (pickCount.value > 0) return true
  return source.value === 'paste' && !!pasteText.value.trim()
})

/** 导入按钮上的字 */
const importLabel = computed(() => {
  if (step.value === 'importing') return '导入中…'
  if (pickCount.value > 0) return `导入 ${pickCount.value} 套`
  if (source.value === 'paste' && pasteText.value.trim() && !pasteItem.value) return '解析并导入'
  return '导入'
})

async function startImport() {
  errors.value = []

  // 粘贴的那份还没解析就先解析（改了文本没点「解析检查」直接点导入的情况）
  if (source.value === 'paste' && !pasteItem.value) parsePaste()

  const items: LocalBankInput[] = []
  if (source.value === 'file') {
    for (const item of validLocalPicked.value) {
      if (item.content) items.push({ title: item.title, content: item.content, fileName: item.fileName })
    }
  } else if (source.value === 'paste') {
    const item = pasteItem.value
    if (item && item.content && !item.errors.length && pasteChecked.value) items.push({ title: item.title, content: item.content })
  }
  if (pickCount.value === 0) {
    // 粘贴的内容解析没通过：错误已经列在上面那一项里，这里再提示一句
    if (source.value === 'paste' && pasteItem.value?.errors.length) errors.value = ['粘贴的内容有问题，按上面的提示改好后再导入']
    return
  }

  // 先确定目标科目：选了「新建」的到这一步才真正创建，用户中途取消就不会留下一个空科目
  let targetId = subjectId.value
  if (targetId === AUTO_SUBJECT) {
    const sub = subject.value
    if (!sub) return
    const created = await createSubject({ name: sub.name, seal: sub.seal, desc: sub.desc })
    if (created instanceof Error) {
      errors.value = [`新建科目失败：${created.message}`]
      return
    }
    targetId = created.id
  } else if (targetId === NEW_SUBJECT) {
    const created = await createSubject({ name: newSubjectName.value, seal: newSubjectSeal.value })
    if (created instanceof Error) {
      errors.value = [`新建科目失败：${created.message}`]
      return
    }
    targetId = created.id
    newSubjectName.value = ''
    newSubjectSeal.value = ''
  }
  if (!subjectById(targetId)) {
    errors.value = ['请选择放到哪个科目']
    return
  }
  // 刚新建的科目回到下拉的正常选项上
  subjectId.value = targetId

  step.value = 'importing'
  progress.value = { current: 0, total: pickCount.value, title: '' }
  let summary: ImportResult
  if (source.value === 'server') {
    const s = server.value
    if (!s) {
      step.value = 'pick'
      return
    }
    summary = await importFromServer(s, pickedRows.value, targetId, (p) => { progress.value = p })
  } else {
    summary = await importLocal(items, mode.value, targetId)
    progress.value = { current: summary.ok.length + summary.failed.length, total: items.length, title: '' }
  }
  result.value = summary
  step.value = 'done'

  // 导成功的从列表里拿掉，方便接着导入别的
  if (source.value === 'server') {
    picked.value = []
  } else if (source.value === 'file') {
    localItems.value = localItems.value.filter(i => summary.failed.some(f => f.title === (i.title || i.fileName)))
    localPicked.value = localPicked.value.filter(k => localItems.value.some(i => i.key === k))
  } else if (summary.ok.length > 0) {
    pasteText.value = ''
  }
  if (summary.failed.length === 0) toast.push(`已导入 ${summary.ok.length} 套题库`, 'ok')
}

/** 结果页的「继续导入」：回到选择状态，保留当前来源与类型 */
function backToPick() {
  step.value = 'pick'
  result.value = null
}

/** 关闭请求：导入进行中不允许关（关了进度就看不见了，也容易重复点） */
function requestClose(v: boolean) {
  if (v === false && step.value === 'importing') {
    toast.push('正在导入，请稍候')
    return
  }
  open.value = v
}

function finish() {
  open.value = false
}
</script>

<template>
  <UiModal :open="open" title="导入题库" width="680px" @update:open="requestClose">
    <div class="local-import">
      <!-- 菜单栏：三种导入方式 -->
      <div class="hub-tabs import-tabs" role="tablist" aria-label="导入方式">
        <button v-for="t in SOURCES" :key="t.key" type="button" role="tab" :aria-selected="source === t.key" @click="source = t.key">
          {{ t.label }}
        </button>
      </div>

      <!-- 题库类型：三种方式都要选。题库 JSON 里不带这个信息，选错了会归到错误的类型下 -->
      <div class="c-field">
        <span class="c-label">题库类型</span>
        <div class="c-row" style="--gap:8px">
          <button type="button" class="c-btn c-btn-sm" :class="mode === 'quiz' ? 'c-btn-primary' : 'c-btn-line'" @click="mode = 'quiz'">答题题库</button>
          <button type="button" class="c-btn c-btn-sm" :class="mode === 'recite' ? 'c-btn-primary' : 'c-btn-line'" @click="mode = 'recite'">背诵题库</button>
        </div>
      </div>

      <!-- ============ 从服务器：先列科目 ============ -->
      <template v-if="source === 'server'">
        <div class="c-field">
          <span class="c-label">服务器</span>
          <select v-if="servers.length" v-model="serverId" class="c-input import-select">
            <option v-for="s in servers" :key="s.id" :value="s.id">{{ s.name }}（{{ s.url }}）</option>
          </select>
          <p v-else class="c-body c-muted">
            还没有服务器。<NuxtLink to="/app/servers" @click="finish">去「服务器」页添加一台</NuxtLink>，拿到地址和 App 密钥后再来导入；也可以切到「本地文件」或「粘贴 JSON」。
          </p>
        </div>

        <template v-if="server">
          <!-- 第一级：科目。点「整科下载」全部下载；点卡片主体进去挑题库 -->
          <div v-if="level === 'subjects'" class="c-field">
            <span class="c-label">服务器上的科目</span>
            <p v-if="loadingSubjects" class="c-body c-muted">正在读取科目…</p>
            <div v-else-if="visibleSubjects.length" class="import-list">
              <div v-for="s in visibleSubjects" :key="s.code" class="import-subject">
                <button type="button" class="import-subject-main" @click="enterSubject(s.code)">
                  <span class="import-subject-seal" aria-hidden="true">{{ s.seal }}</span>
                  <span class="import-subject-text">
                    <b>{{ s.name }}</b>
                    <span class="c-micro c-muted">{{ s.counts[mode]?.bank_count ?? 0 }} 套{{ modeLabel }}题库 · {{ s.counts[mode]?.question_count ?? 0 }} 题</span>
                    <span class="c-micro import-subject-hint">
                      <template v-if="subjectByName(s.name)">下载到本机科目「{{ s.name }}」</template>
                      <template v-else>整科下载会新建科目「{{ s.name }}」</template>
                      · 点这里挑题库
                    </span>
                  </span>
                </button>
                <button type="button" class="c-btn c-btn-primary c-btn-sm" :disabled="step === 'importing'" @click="startWholeSubject(s)">整科下载</button>
              </div>
            </div>
            <p v-else class="c-body c-muted">这台服务器上还没有{{ modeLabel }}题库。</p>
          </div>

          <!-- 第二级：点进的科目下的题库，勾哪几套 -->
          <div v-else-if="subject" class="c-field">
            <span class="c-label import-pick-head">
              <button type="button" class="c-btn c-btn-line c-btn-sm" @click="level = 'subjects'">‹ 科目列表</button>
              <span class="import-subject-title">「{{ subject.name }}」的{{ modeLabel }}题库</span>
              <button type="button" class="c-btn c-btn-line c-btn-sm" :disabled="!remoteBanks.length" @click="toggleAll">
                {{ picked.length === remoteBanks.length && remoteBanks.length ? '全不选' : '全选' }}
              </button>
            </span>
            <p v-if="loadingBanks" class="c-body c-muted">正在读取题库列表…</p>
            <div v-else-if="remoteBanks.length" class="import-list">
              <label v-for="b in remoteBanks" :key="b.id" class="import-item">
                <input v-model="picked" type="checkbox" :value="b.id">
                <span class="import-item-text">
                  <b>{{ b.title }}</b>
                  <span class="c-micro c-muted">{{ b.question_count }} 题<template v-if="isImported(b)"> · 已导入（再导入会覆盖更新，进度保留）</template></span>
                </span>
              </label>
            </div>
            <p v-else class="c-body c-muted">这个科目下还没有{{ modeLabel }}题库。</p>
          </div>
        </template>
      </template>

      <!-- ============ 本地文件（可多选） ============ -->
      <template v-else-if="source === 'file'">
        <div class="c-field">
          <span class="c-label import-pick-head">
            题库文件
            <span class="c-row import-file-ops" style="--gap:8px">
              <button type="button" class="c-btn c-btn-primary c-btn-sm" :disabled="step === 'importing'" @click="pickFiles">选择文件（可多选）</button>
              <button v-if="localItems.length" type="button" class="c-btn c-btn-line c-btn-sm" @click="toggleAllLocal">{{ allLocalPicked ? '全不选' : '全选' }}</button>
              <button v-if="localItems.length" type="button" class="c-btn c-btn-line c-btn-sm" @click="clearLocal">清空</button>
            </span>
          </span>
          <!-- 原生文件框与整体样式不搭：视觉隐藏，用上面的按钮触发 -->
          <input ref="fileInput" class="c-sr" type="file" accept=".json,application/json" multiple @change="onFiles">
          <p v-if="!localItems.length" class="c-body c-muted">选一个或多个题库 JSON 文件（可以分几次选，后选的会加到清单里）。格式与网站「本地题库」的相同。</p>
          <div v-else class="import-list">
            <div v-for="it in localItems" :key="it.key" class="import-item" :class="{ 'is-error': it.errors.length > 0 }">
              <input v-model="localPicked" type="checkbox" :value="it.key" :disabled="it.errors.length > 0">
              <span class="import-item-text">
                <b>{{ it.title || it.fileName }}</b>
                <span v-if="it.title && it.title !== it.fileName" class="c-micro c-muted import-file-name">{{ it.fileName }}</span>
                <span class="c-micro c-muted">
                  <template v-if="it.errors.length">无法导入</template>
                  <template v-else>{{ it.questionCount }} 题<template v-if="localExists(it)"> · 本机已有同名题库（再导入会覆盖更新，进度保留）</template></template>
                </span>
                <ul v-if="it.errors.length" class="import-item-errors">
                  <li v-for="(e, n) in it.errors.slice(0, 3)" :key="n">{{ e }}</li>
                  <li v-if="it.errors.length > 3">……还有 {{ it.errors.length - 3 }} 条</li>
                </ul>
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- ============ 粘贴 JSON ============ -->
      <template v-else>
        <div class="c-field">
          <span class="c-label import-pick-head">
            粘贴题库 JSON
            <button type="button" class="c-btn c-btn-line c-btn-sm" @click="showSample = !showSample">{{ showSample ? '收起' : '查看' }}示例格式</button>
          </span>
          <textarea v-model="pasteText" class="local-import-textarea" rows="7" placeholder='{"meta":{"title":"…"},"questions":[…]}' />
          <!-- 示例跟着上面的「题库类型」走：选背诵时显示背诵版 -->
          <div v-if="showSample" class="local-sample">
            <pre>{{ sampleText }}</pre>
            <button type="button" class="c-btn c-btn-line c-btn-sm" @click="copySample">复制</button>
          </div>
          <button type="button" class="c-btn c-btn-line c-btn-sm" :disabled="!pasteText.trim()" @click="parsePaste">解析检查</button>

          <div v-if="pasteItem" class="import-list">
            <div class="import-item" :class="{ 'is-error': pasteItem.errors.length > 0 }">
              <input v-model="pasteChecked" type="checkbox" :disabled="pasteItem.errors.length > 0">
              <span class="import-item-text">
                <b>{{ pasteItem.title || '未命名题库' }}</b>
                <span class="c-micro c-muted">
                  <template v-if="pasteItem.errors.length">无法导入</template>
                  <template v-else>{{ pasteItem.questionCount }} 题<template v-if="localExists(pasteItem)"> · 本机已有同名题库（再导入会覆盖更新，进度保留）</template></template>
                </span>
                <ul v-if="pasteItem.errors.length" class="import-item-errors">
                  <li v-for="(e, n) in pasteItem.errors.slice(0, 5)" :key="n">{{ e }}</li>
                  <li v-if="pasteItem.errors.length > 5">……还有 {{ pasteItem.errors.length - 5 }} 条</li>
                </ul>
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- ============ 放到哪个科目（整科下载不用选：它自动建同名科目） ============ -->
      <div v-if="showSubjectPick" class="c-field">
        <span class="c-label">放到哪个科目</span>
        <select v-model="subjectId" class="c-input import-select">
          <option v-for="f in library.folders" :key="f.id" :value="f.id">{{ f.name }}（{{ subjectBankCount(f.id) }} 套）</option>
          <option v-if="autoOption" :value="AUTO_SUBJECT">{{ autoOption.label }}</option>
          <option :value="NEW_SUBJECT">新建科目…</option>
        </select>
        <div v-if="subjectId === NEW_SUBJECT" class="c-row import-new-subject" style="--gap:8px">
          <input v-model="newSubjectName" class="c-input import-new-name" placeholder="新科目的名称，如：电力法规" maxlength="20">
          <input v-model="newSubjectSeal" class="c-input import-new-seal" placeholder="印章字（可选）" maxlength="2">
        </div>
        <p v-if="!library.folders.length && !autoOption && subjectId !== NEW_SUBJECT" class="c-micro c-muted">本机还没有科目，选「新建科目…」建一个。</p>
      </div>

      <!-- 错误 -->
      <ul v-if="errors.length" class="local-errors">
        <li v-for="(e, i) in errors" :key="i">{{ e }}</li>
      </ul>

      <!-- 进度 -->
      <div v-if="step === 'importing' && progress" class="import-progress">
        <p class="c-body">
          <template v-if="source === 'server'">正在导入第 {{ progress.current }} / {{ progress.total }} 套：{{ progress.title || '准备中…' }}</template>
          <template v-else>正在把 {{ progress.total }} 套题库存进本机…</template>
        </p>
        <progress v-if="source === 'server'" class="import-bar" :value="progress.current" :max="progress.total" />
        <p class="c-micro c-muted">题库正在存进本机，期间不要关闭页面。</p>
      </div>

      <!-- 结果 -->
      <div v-if="step === 'done' && result" class="import-result">
        <p class="c-body">
          导入完成：<b>{{ result.ok.length }}</b> 套成功<template v-if="result.failed.length">，<b>{{ result.failed.length }}</b> 套失败</template>。
        </p>
        <ul v-if="result.ok.length" class="import-ok">
          <li v-for="t in result.ok" :key="t">{{ t }}</li>
        </ul>
        <ul v-if="result.failed.length" class="local-errors">
          <li v-for="f in result.failed" :key="f.title">{{ f.title }}：{{ f.message }}</li>
        </ul>
      </div>
    </div>

    <template #footer>
      <button type="button" class="c-btn c-btn-line" :disabled="step === 'importing'" @click="requestClose(false)">{{ step === 'done' ? '关闭' : '取消' }}</button>
      <button v-if="step === 'done'" type="button" class="c-btn c-btn-line" @click="backToPick">继续导入</button>
      <!-- 服务器的科目列表那一级没有「导入」按钮（每一科用自己的「整科下载」） -->
      <button v-else-if="!(source === 'server' && level === 'subjects')" type="button" class="c-btn c-btn-primary" :disabled="!canImport" @click="startImport">
        {{ importLabel }}
      </button>
    </template>
  </UiModal>
</template>

<style scoped>
/* 菜单栏沿用学习页的胶囊分段控件（.hub-tabs），只把外边距收一收 */
.import-tabs {
  margin: 0 0 4px;
}
/* 清单：卡片里的可滚动列表（最多约六行高） */
.import-list {
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  max-height: 300px;
  overflow-y: auto;
}
.import-item,
.import-subject {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-top: 1px solid var(--line);
}
.import-item:first-child,
.import-subject:first-child {
  border-top: 0;
}
/* 题库行：勾一行选一套 */
.import-item {
  cursor: pointer;
}
.import-item input {
  margin-top: 4px;
  flex: none;
  accent-color: var(--accent);
}
.import-item-text {
  display: block;
  min-width: 0;
}
.import-item-text b {
  display: block;
  font-weight: 500;
}
.import-item.is-error {
  cursor: default;
}
.import-item.is-error b {
  color: var(--accent-hover);
}
.import-file-name {
  display: block;
  overflow-wrap: anywhere;
}
.import-item-errors {
  margin: 4px 0 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--accent-hover);
}
/* 科目行：左边是可点的主体（进去挑题库），右边是「整科下载」 */
.import-subject {
  align-items: center;
}
.import-subject-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-1);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.import-subject-main:hover b {
  color: var(--accent);
}
.import-subject-seal {
  flex: none;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--accent);
  border-radius: 4px;
  color: var(--accent);
  font-size: 14px;
  line-height: 1;
}
.import-subject-text {
  display: block;
  min-width: 0;
}
.import-subject-text b {
  display: block;
  font-weight: 500;
}
.import-subject-text .c-micro,
.import-subject-hint {
  display: block;
}
.import-subject-title {
  flex: 1;
  min-width: 0;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.import-pick-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.import-file-ops {
  flex: none;
  margin-left: auto;
}
.import-select {
  width: 100%;
}
.import-new-name {
  flex: 1;
  min-width: 0;
}
.import-new-seal {
  flex: none;
  width: 150px;
}
.import-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.import-bar {
  width: 100%;
  height: 8px;
  accent-color: var(--accent);
}
.import-ok {
  margin: 0;
  padding-left: 20px;
  font-size: 13px;
  color: var(--text-2);
}
@media (max-width: 768px) {
  /* 窄屏：操作按钮换到标签下一行并各占一份 */
  .import-pick-head {
    flex-wrap: wrap;
  }
  .import-file-ops {
    flex: 1 1 100%;
    margin-left: 0;
  }
  .import-file-ops > * {
    flex: 1;
  }
  /* 窄屏：科目行上下排，「整科下载」撑满一行 */
  .import-subject {
    flex-direction: column;
    align-items: stretch;
  }
  /* 窄屏：新科目的名称与印章各占一行 */
  .import-new-subject {
    flex-wrap: wrap;
  }
  .import-new-name,
  .import-new-seal {
    flex: 1 1 100%;
    width: auto;
  }
}
</style>
