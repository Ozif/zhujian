<script setup lang="ts">
// @description 题库管理页（仅 App，/app/banks）：两级——先列科目，点进科目才看它的题库（题库里用 Tab 切答题 / 背诵）
// @see ../../composables/useAppLibrary.ts（数据与操作）、../../components/app/ImportBanksModal.vue（导入弹窗）、../hub/ModeTabs.vue（题库级里的 Tab）
// 2026-12-30 用户定：
//   - 按「科目」管理而不是文件夹（文件夹只是存储上的分组方式，界面上不出现「文件夹」三个字）
//   - 先列科目、点进去才看题库，没有「全部题库」这种平铺视图
//   - 答题 / 背诵的 Tab 只在点进科目后显示，科目列表不显示（科目卡上直接写答题几套、背诵几套）
//   - 学习页不放本机题库入口卡，导入题库只在这里
// 交互沿用用户对后台的偏好：新建 / 编辑走「工具栏按钮 + 弹窗」；破坏性操作弹确认并写明会删什么、不可逆。
// 网站构建里不打包这一页：nuxt.config.ts 的 pages:extend 把 /app/* 从路由表里摘掉了（routeRules 再 302 回首页）。
// 下面这句只是双保险——万一哪天有人把它加回路由表，也不会在网站里露出一个没有数据的页面
import type { AppBank } from '~/composables/useAppLibrary'

if (!__APP_BUILD__) {
  await navigateTo('/', { redirectCode: 302 })
}

// 页面标题（App 构建下 usePageSeo 只设标题；网站构建不打包这一页）
usePageSeo({ title: '题库管理', description: '管理本机的科目与题库：从服务器、本地文件或粘贴的 JSON 导入' })

const toast = useToast()
const { library, bankById, subjectById, createSubject, updateSubject, deleteSubject, moveBank, deleteBank } = useAppLibrary()
const { byId: serverById } = useAppServers()

// ---- 两级视图：空串 = 科目列表；某个科目的 id = 这个科目的题库列表 ----
const activeSubjectId = ref('')
// 当前科目被删掉后回到科目列表
watch(() => library.value.folders, (folders) => {
  if (activeSubjectId.value && !folders.some(f => f.id === activeSubjectId.value)) activeSubjectId.value = ''
})

// ---- 题库级里的 Tab：答题 / 背诵。只影响点进去之后的题库列表；科目卡上的数字不分类型 ----
type BankMode = 'quiz' | 'recite'
const BANK_MODES = ['quiz', 'recite'] as const
const MODE_LABEL: Record<string, string> = { quiz: '答题', recite: '背诵' }
const mode = ref<BankMode>('quiz')
const modeLabel = computed(() => MODE_LABEL[mode.value])

function setMode(m: 'quiz' | 'recite' | 'knowledge') {
  if (m === 'knowledge') return
  mode.value = m
}

const activeSubject = computed(() => subjectById(activeSubjectId.value))

/** 科目卡上要显示的数：答题几套、背诵几套、一共几题；全部类型一共几套（决定空科目能不能删） */
const subjectCards = computed(() => {
  const cards = []
  for (const f of library.value.folders) {
    let quizCount = 0
    let reciteCount = 0
    let questions = 0
    for (const b of library.value.banks) {
      if (b.subjectId !== f.id) continue
      questions += b.questionCount
      if (b.mode === 'quiz') quizCount += 1
      else reciteCount += 1
    }
    cards.push({ ...f, quizCount, reciteCount, questions, total: quizCount + reciteCount })
  }
  return cards
})

/** 科目卡上那一行字，如「答题 4 套 · 背诵 1 套 · 120 题」；一套都没有就是「还没有题库」 */
function cardStat(f: { quizCount: number; reciteCount: number; questions: number }): string {
  if (!f.quizCount && !f.reciteCount) return '还没有题库'
  let text = ''
  if (f.quizCount) text += `答题 ${f.quizCount} 套`
  if (f.reciteCount) text += `${text ? ' · ' : ''}背诵 ${f.reciteCount} 套`
  return `${text} · ${f.questions} 题`
}

/** 当前科目下、当前类型的题库（题库级列表） */
const visibleBanks = computed(() =>
  library.value.banks.filter(b => b.subjectId === activeSubjectId.value && b.mode === mode.value),
)

/** 当前科目下一共几套题库（不分类型）：科目没有简介时显示在标题下 */
const activeBankTotal = computed(() => library.value.banks.filter(b => b.subjectId === activeSubjectId.value).length)

/** 这套题库是从哪来的：服务器（显示服务器名）/ 本地文件（显示文件名）/ 粘贴导入 */
function sourceLabel(b: AppBank): string {
  if (b.serverId) return serverById(b.serverId)?.name ?? '已移除的服务器'
  if (b.fileName) return `本地文件 · ${b.fileName}`
  return '粘贴导入'
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('zh-CN')
}

// ---- 导入弹窗：类型跟着顶部 Tab，「放到哪个科目」默认是正在看的那一科 ----
const importOpen = ref(false)

// ---- 新建 / 编辑科目弹窗（共用一个表单：名称 / 印章字 / 简介）----
const subjectDialog = ref(false)
const subjectForm = reactive<{ id: string; name: string; seal: string; desc: string }>({ id: '', name: '', seal: '', desc: '' })
const subjectSaving = ref(false)

function openSubjectDialog(id: string) {
  const s = id ? subjectById(id) : null
  Object.assign(subjectForm, { id, name: s?.name ?? '', seal: s?.seal ?? '', desc: s?.desc ?? '' })
  subjectDialog.value = true
}

async function submitSubject() {
  subjectSaving.value = true
  let createdId = ''
  try {
    if (subjectForm.id) {
      const saved = await updateSubject(subjectForm.id, { name: subjectForm.name, seal: subjectForm.seal, desc: subjectForm.desc })
      if (saved instanceof Error) {
        toast.push(saved.message, 'err')
        return
      }
    } else {
      const created = await createSubject({ name: subjectForm.name, seal: subjectForm.seal, desc: subjectForm.desc })
      if (created instanceof Error) {
        toast.push(created.message, 'err')
        return
      }
      createdId = created.id
    }
  } finally {
    subjectSaving.value = false
  }
  // 新建的科目直接进去看（空着，等导入）
  if (createdId) activeSubjectId.value = createdId
  toast.push(subjectForm.id ? '已保存' : '已新建科目', 'ok')
  subjectDialog.value = false
}

// ---- 删除科目确认：连带删掉它下面的题库，确认框里写明几套、几题、不可恢复（2026-12-30 用户定：有题库也允许直接删）----
const deleteSubjectTarget = ref<string | null>(null)
const deleteSubjectInfo = computed(() => {
  const id = deleteSubjectTarget.value
  const subject = id ? subjectById(id) : null
  if (!subject) return null
  const banks = library.value.banks.filter(b => b.subjectId === id)
  let questions = 0
  for (const b of banks) questions += b.questionCount
  return { name: subject.name, bankCount: banks.length, questions }
})
async function confirmDeleteSubject() {
  const id = deleteSubjectTarget.value
  deleteSubjectTarget.value = null
  if (!id) return
  const result = await deleteSubject(id)
  if (result instanceof Error) toast.push(result.message, 'err')
  else toast.push('已删除科目', 'ok')
}

// ---- 移动题库弹窗：换一个科目 ----
const moveDialog = ref(false)
const moveForm = reactive<{ bankId: string; subjectId: string }>({ bankId: '', subjectId: '' })
function openMoveDialog(bankId: string) {
  moveForm.bankId = bankId
  moveForm.subjectId = bankById(bankId)?.subjectId ?? ''
  moveDialog.value = true
}
async function submitMove() {
  const result = await moveBank(moveForm.bankId, moveForm.subjectId)
  if (result instanceof Error) {
    toast.push(result.message, 'err')
    return
  }
  moveDialog.value = false
  toast.push('已移动', 'ok')
}

// ---- 删除题库确认：写明会删什么、不可逆 ----
const deleteBankTarget = ref<string | null>(null)
async function confirmDeleteBank() {
  const id = deleteBankTarget.value
  deleteBankTarget.value = null
  if (!id) return
  const result = await deleteBank(id)
  if (result instanceof Error) toast.push(result.message, 'err')
  else toast.push('已删除题库', 'ok')
}
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="题库管理">
    <div class="c-wrap">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <template v-if="activeSubject">
          <NuxtLink to="/app/banks" @click.prevent="activeSubjectId = ''">题库</NuxtLink><span class="sep" aria-hidden="true">›</span>
          <span aria-current="page">{{ activeSubject.name }}</span>
        </template>
        <template v-else>
          <span aria-current="page">题库</span>
        </template>
      </nav>

      <div class="gf-chapter">
        <span class="gf-seal" data-kind="zhu" style="--size:40px">叁</span>
        <h1 class="c-h1">题库管理</h1>
        <p class="c-muted">本机共 {{ library.banks.length }} 套题库 · {{ library.folders.length }} 个科目。题库只存在这台设备上。</p>
      </div>

      <!-- 工具栏：新建 / 编辑都走弹窗，这里只放入口 -->
      <div class="c-row banks-toolbar">
        <button type="button" class="c-btn c-btn-primary" @click="importOpen = true">
          <svg class="c-icon" aria-hidden="true"><use href="#i-upload" /></svg>导入题库
        </button>
        <button v-if="!activeSubject" type="button" class="c-btn c-btn-line" @click="openSubjectDialog('')">
          <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>新建科目
        </button>
      </div>

      <!-- 第一级：科目卡（不分答题 / 背诵）。点卡片主体进去看题库；编辑 / 删除在卡片下方（手机没有悬停，所以常显） -->
      <template v-if="!activeSubject">
        <p v-if="!subjectCards.length" class="c-body c-muted banks-empty">
          还没有科目。点「新建科目」建一个；导入题库的时候也可以当场新建。
        </p>
        <div v-else class="banks-grid c-reveal">
          <div v-for="f in subjectCards" :key="f.id" class="c-card banks-card" :class="{ 'is-empty': !f.total }">
            <button type="button" class="banks-card-main" @click="activeSubjectId = f.id">
              <h2 class="c-h3">{{ f.name }}</h2>
              <p class="c-micro">{{ cardStat(f) }}</p>
              <p v-if="f.desc" class="c-body c-muted">{{ f.desc }}</p>
            </button>
            <span class="gf-seal" data-kind="zhu" style="--size:36px" aria-hidden="true">{{ f.seal }}</span>
            <div class="banks-card-ops">
              <button type="button" class="c-btn c-btn-line c-btn-sm" @click="openSubjectDialog(f.id)">编辑</button>
              <button type="button" class="c-btn c-btn-line c-btn-sm banks-danger" @click="deleteSubjectTarget = f.id">删除</button>
            </div>
          </div>
        </div>
      </template>

      <!-- 第二级：这个科目下、当前类型的题库 -->
      <div v-else class="c-card banks-main">
        <div class="banks-main-head">
          <button type="button" class="banks-back" @click="activeSubjectId = ''">
            <svg class="c-icon banks-back-icon" aria-hidden="true"><use href="#i-chevron-right" /></svg>所有科目
          </button>
          <div class="banks-main-title">
            <span class="gf-seal" data-kind="zhu" style="--size:44px" aria-hidden="true">{{ activeSubject.seal }}</span>
            <div class="banks-main-text">
              <h2 class="c-h2">{{ activeSubject.name }}</h2>
              <p class="c-micro c-muted">{{ activeSubject.desc || `${activeBankTotal} 套题库` }}</p>
            </div>
            <button type="button" class="c-btn c-btn-line c-btn-sm" @click="openSubjectDialog(activeSubject.id)">编辑科目</button>
          </div>
          <!-- 答题 / 背诵的 Tab 只在点进科目后出现：下面的列表只列当前类型的题库 -->
          <ModeTabs :mode="mode" :modes="BANK_MODES" label="题库类型" class="banks-mode-tabs" @change="setMode" />
        </div>

        <p v-if="!visibleBanks.length" class="c-body c-muted banks-empty">
          这个科目下还没有{{ modeLabel }}题库。点「导入题库」加进来。
        </p>
        <ul v-else class="banks-list">
          <li v-for="b in visibleBanks" :key="b.id" class="banks-item">
            <div class="banks-item-text">
              <b>{{ b.title }}</b>
              <span class="c-micro c-muted">{{ b.questionCount }} 题 · 来自 {{ sourceLabel(b) }} · {{ fmtDate(b.importedAt) }} 导入</span>
            </div>
            <div class="banks-item-ops">
              <NuxtLink class="c-btn c-btn-primary c-btn-sm" :to="`/${b.mode}/${b.subjectId}`">打开</NuxtLink>
              <button type="button" class="c-btn c-btn-line c-btn-sm" @click="openMoveDialog(b.id)">移动到…</button>
              <button type="button" class="c-btn c-btn-line c-btn-sm banks-danger" @click="deleteBankTarget = b.id">删除</button>
            </div>
          </li>
        </ul>
      </div>
    </div>

    <ImportBanksModal v-model:open="importOpen" :initial-mode="mode" :initial-subject="activeSubjectId" />

    <!-- 新建 / 编辑科目 -->
    <UiModal v-model:open="subjectDialog" :title="subjectForm.id ? '编辑科目' : '新建科目'" width="460px">
      <label class="c-field">
        <span class="c-label">科目名称</span>
        <input v-model="subjectForm.name" class="c-input" placeholder="如：线性代数" maxlength="20" @keydown.enter.prevent="submitSubject">
      </label>
      <label class="c-field">
        <span class="c-label">印章字（可选，1～2 个字）</span>
        <input v-model="subjectForm.seal" class="c-input" placeholder="不填就取名称的第一个字" maxlength="2" @keydown.enter.prevent="submitSubject">
      </label>
      <label class="c-field">
        <span class="c-label">一句话简介（可选）</span>
        <input v-model="subjectForm.desc" class="c-input" placeholder="学习页的科目卡上会显示" maxlength="60" @keydown.enter.prevent="submitSubject">
      </label>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="subjectDialog = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" :disabled="!subjectForm.name.trim() || subjectSaving" @click="submitSubject">{{ subjectForm.id ? '保存' : '新建' }}</button>
      </template>
    </UiModal>

    <!-- 删除科目：连带删掉它下面的题库，写明几套、不可恢复 -->
    <UiModal :open="!!deleteSubjectTarget" title="删除科目" width="440px" @update:open="v => { if (!v) deleteSubjectTarget = null }">
      <template v-if="deleteSubjectInfo">
        <p class="c-body">
          将删除科目「{{ deleteSubjectInfo.name }}」<template v-if="deleteSubjectInfo.bankCount">和它下面的 {{ deleteSubjectInfo.bankCount }} 套题库（共 {{ deleteSubjectInfo.questions }} 道题），连同作答记录和错题本一起清除</template>。
        </p>
        <p class="c-body c-muted">
          此操作不可恢复。<template v-if="deleteSubjectInfo.bankCount">之后想要回来，需要重新导入。</template>
        </p>
      </template>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="deleteSubjectTarget = null">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="confirmDeleteSubject">删除</button>
      </template>
    </UiModal>

    <!-- 移动题库：换一个科目 -->
    <UiModal v-model:open="moveDialog" title="移动到科目" width="420px">
      <label class="c-field">
        <span class="c-label">{{ bankById(moveForm.bankId)?.title ?? '题库' }} 移到</span>
        <select v-model="moveForm.subjectId" class="qz-select banks-select">
          <option v-for="f in library.folders" :key="f.id" :value="f.id">{{ f.name }}</option>
        </select>
      </label>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="moveDialog = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="submitMove">移动</button>
      </template>
    </UiModal>

    <!-- 删除题库：写明会删什么、不可逆 -->
    <UiModal :open="!!deleteBankTarget" title="删除题库" width="460px" @update:open="v => { if (!v) deleteBankTarget = null }">
      <p class="c-body">
        将从本机删除「{{ bankById(deleteBankTarget ?? '')?.title ?? '' }}」的 {{ bankById(deleteBankTarget ?? '')?.questionCount ?? 0 }} 道题，连同它的作答记录和错题本一起清除。
      </p>
      <p class="c-body c-muted">此操作不可逆。之后想要回来，需要重新导入。</p>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="deleteBankTarget = null">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="confirmDeleteBank">删除</button>
      </template>
    </UiModal>
  </section>
</template>

<style scoped>
.banks-toolbar {
  margin: 16px 0 20px;
  --gap: 10px;
}
/* 科目卡：宽屏三列并排、每张宽度固定（与学习页的科目卡一致）；窄屏单列 */
.banks-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}
.banks-card {
  position: relative;
  flex: 0 1 calc((100% - 48px) / 3);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
}
/* 卡片主体是一个撑满的按钮：点哪儿都能进去 */
.banks-card-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--text-1);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* 右上角是印章，标题给它让出位置 */
.banks-card-main .c-h3 {
  padding-right: 44px;
}
.banks-card .gf-seal {
  position: absolute;
  right: 16px;
  top: 16px;
}
/* 当前类型下没有题库的科目：数字那一行变淡 */
.banks-card.is-empty .c-micro {
  color: var(--text-3);
}
.banks-card-ops {
  display: flex;
  gap: 8px;
}
.banks-card-ops > * {
  flex: 1;
}
/* 第二级：题库卡片 */
.banks-main-head {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 8px;
}
.banks-back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  border: 0;
  padding: 4px 0;
  background: transparent;
  color: var(--text-3);
  font: inherit;
  cursor: pointer;
}
/* 图标库里只有向右的箭头，翻过来用 */
.banks-back-icon {
  transform: scaleX(-1);
}
.banks-main-title {
  display: flex;
  align-items: center;
  gap: 14px;
}
/* 题库级里的 Tab：全站 .hub-tabs 自带上下外边距（学习页标题下用），卡片里收紧 */
.banks-mode-tabs {
  margin: 0 0 4px;
}
.banks-main-text {
  flex: 1;
  min-width: 0;
}
.banks-empty {
  padding: 12px 0;
}
.banks-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.banks-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--line);
}
.banks-item:first-child {
  border-top: 0;
}
.banks-item-text {
  flex: 1;
  min-width: 0;
  display: block;
}
.banks-item-text b {
  display: block;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.banks-item-ops {
  flex: none;
  display: flex;
  gap: 6px;
}
.banks-danger {
  color: var(--accent-hover);
}
.banks-select {
  width: 100%;
}
@media (max-width: 768px) {
  .banks-card {
    flex: 1 1 100%;
  }
  .banks-main-title {
    flex-wrap: wrap;
  }
  .banks-item {
    flex-direction: column;
    align-items: stretch;
  }
  .banks-item-ops > * {
    flex: 1;
  }
}
</style>
