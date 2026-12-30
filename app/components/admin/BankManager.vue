<script setup lang="ts">
// @description 题库页签：子页签（答题/背诵/知识点/科目）+ 上传/编辑/删除 + ★同步索引 + 知识点（上传 PDF / 添加链接）
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 #adm-tab-bank（adm-tabs / adm-toolbar / quiz-card）
// 「科目」子页签的内容在 SubjectManager.vue：科目增删改后它 emit('changed')，这里刷新科目下拉
// 2026-12-28 用户要求去掉了搜索框和「导出全部」按钮，也去掉了子页签上方那句「某科 · N 套 · N 题」的说明文字
const { subjects, refresh: refreshSubjects } = useSubjects()
const toast = useToast()
const sub = ref<'quiz' | 'recite' | 'knowledge' | 'subject'>('quiz')
const subject = ref('dianqi')
const banks = ref<any[]>([])
const knowledge = ref<any[]>([])
const busy = ref(false)
const resyncReport = ref<any | null>(null)

// App 跨域访问密钥（2026-12-30 用户要求：所有管理员都能看到，方便填进 App 的「服务器」页）。
// 它是服务器环境变量 NUXT_APP_KEY，由 /api/app-key 给已登录的管理员；没配置时是空字符串，取不到（会话过期等）时是 null
const appKey = ref<string | null>(null)
async function loadAppKey() {
  try {
    const res = await $fetch<{ key: string }>('/api/app-key')
    appKey.value = res.key
  } catch {
    // 取不到就整块不显示，也不弹错误：这一块只是个辅助入口，页签里的其它功能照常
    appKey.value = null
  }
}
onMounted(loadAppKey)

/** 点一下密钥就复制。复制失败时提示手动选中复制（与密钥页同一个做法） */
async function copyAppKey() {
  if (!appKey.value) return
  const copied = await navigator.clipboard.writeText(appKey.value).then(() => true).catch(() => false)
  if (!copied) { toast.push('复制失败：请手动选中密钥复制', 'err'); return }
  toast.push('App 密钥已复制', 'ok')
}

const editorOpen = ref(false)
const editorBank = ref<any | null>(null)
const editorTitle = ref('')
// 科目子页签的组件实例：工具栏的「新建科目」按钮要调它的 openCreate() 打开弹窗
const subjectManager = ref<{ openCreate: () => void } | null>(null)

async function loadBanks() {
  // 科目子页签自己取数据（/api/subjects/list），不走题库 / 知识点接口
  if (sub.value === 'subject') return
  if (sub.value === 'knowledge') {
    knowledge.value = await $fetch('/api/knowledge', { query: { subject: subject.value } })
    return
  }
  banks.value = await $fetch('/api/banks', { query: { subject: subject.value, mode: sub.value } })
}
watch([sub, subject], loadBanks, { immediate: true })

const subjectName = computed(() => subjects.value.find(s => s.code === subject.value)?.name ?? subject.value)

// 题型分布（从索引拿不到，先只显示题数；编辑时能看到详情）
async function resync() {
  if (!confirm('将扫描服务器 data/ 目录，补建缺失索引并清除已删文件的索引。继续？')) return
  busy.value = true
  try {
    resyncReport.value = await $fetch('/api/banks/resync', { method: 'POST' })
    toast.push(`同步完成：新增 ${resyncReport.value.added.length} · 更新 ${resyncReport.value.updated.length} · 清除 ${resyncReport.value.removed.length}`, 'ok')
    await loadBanks()
    // 同步会改各科目的题库数，科目列表（含计数）也刷一下
    await refreshSubjects()
  } catch (e: any) {
    toast.push(e?.data?.statusMessage || '同步失败', 'err')
  } finally {
    busy.value = false
  }
}

/** 科目子页签增删改之后：刷新科目下拉；当前选中的科目被删了就切到第一个 */
async function onSubjectsChanged() {
  await refreshSubjects()
  if (!subjects.value.some(s => s.code === subject.value)) subject.value = subjects.value[0]?.code ?? ''
}

function openEditor(bank: any | null) {
  editorBank.value = bank
  editorTitle.value = bank ? '编辑题库' : '上传题库'
  editorOpen.value = true
}
async function removeBank(b: any) {
  if (!confirm(`删除题库「${b.title}」？文件也会一并删除。`)) return
  try {
    await $fetch(`/api/banks/delete/${encodeURIComponent(b.id)}`, { method: 'DELETE' })
    toast.push('已删除', 'ok')
    await loadBanks()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '删除失败', 'err') }
}

// 知识点
const pdfInput = ref<HTMLInputElement | null>(null)
const linkOpen = ref(false)
const linkTitle = ref('')
const linkUrl = ref('')
async function uploadPdf(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  busy.value = true
  try {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('subject', subject.value)
    await $fetch('/api/knowledge/file', { method: 'POST', body: fd })
    toast.push('PDF 已上传', 'ok')
    await loadBanks()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '上传失败', 'err') }
  finally {
    busy.value = false
    if (pdfInput.value) pdfInput.value.value = ''
  }
}
async function addLink() {
  if (!linkTitle.value.trim() || !linkUrl.value.trim()) { toast.push('标题和链接都要填', 'err'); return }
  try {
    await $fetch('/api/knowledge/link', { method: 'POST', body: { subject: subject.value, title: linkTitle.value, url: linkUrl.value } })
    toast.push('链接已添加', 'ok')
    linkOpen.value = false; linkTitle.value = ''; linkUrl.value = ''
    await loadBanks()
  } catch (e: any) { toast.push(e?.data?.statusMessage || '添加失败', 'err') }
}
async function removeKnowledge(it: any) {
  if (!confirm(`删除「${it.title}」？`)) return
  const path = it.kind === 'pdf' ? `/api/knowledge/file/${encodeURIComponent(it.id)}` : `/api/knowledge/link/${encodeURIComponent(it.id)}`
  await $fetch(path, { method: 'DELETE' })
  toast.push('已删除', 'ok')
  await loadBanks()
}
const sizeText = (n: number | null) => n ? (n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB') : ''
const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('zh-CN')
</script>

<template>
  <section class="adm-pane">
    <div class="c-page-head" style="margin-bottom:var(--gap)">
      <h1 class="c-h1">题库管理</h1>
    </div>

    <!-- App 密钥：标题正下方。底色沿用答题页公式的样式（app.css 的 .adm-appkey-value），整段是个按钮，点一下复制 -->
    <div v-if="appKey !== null" class="adm-appkey">
      <span class="c-micro c-muted">App 密钥</span>
      <template v-if="appKey">
        <button type="button" class="adm-appkey-value" title="点击复制" @click="copyAppKey">{{ appKey }}</button>
        <span class="c-micro c-muted">点击复制</span>
      </template>
      <span v-else class="c-micro c-muted">服务器还没有配置（环境变量 NUXT_APP_KEY）</span>
    </div>

    <!-- 同步报告 -->
    <div v-if="resyncReport" class="adm-report c-card">
      <b class="c-h3">上次同步索引</b>
      <span class="c-micro">新增 {{ resyncReport.added.length }} · 更新 {{ resyncReport.updated.length }} · 清除 {{ resyncReport.removed.length }}<span v-if="resyncReport.errors.length"> · 跳过 {{ resyncReport.errors.length }}</span></span>
      <ul v-if="resyncReport.errors.length" class="adm-errors"><li v-for="(e, i) in resyncReport.errors" :key="i">{{ e }}</li></ul>
    </div>

    <div class="adm-tabs" role="tablist" aria-label="题库子页签">
      <button type="button" role="tab" data-bank-tab="ans" :aria-selected="sub === 'quiz'" @click="sub = 'quiz'">答题</button>
      <button type="button" role="tab" data-bank-tab="recite" :aria-selected="sub === 'recite'" @click="sub = 'recite'">背诵</button>
      <button type="button" role="tab" data-bank-tab="kn" :aria-selected="sub === 'knowledge'" @click="sub = 'knowledge'">知识点</button>
      <button type="button" role="tab" data-bank-tab="subject" :aria-selected="sub === 'subject'" @click="sub = 'subject'">科目</button>
    </div>

    <div class="adm-toolbar">
      <!-- 科目下拉：答题 / 背诵 / 知识点三个子页签共用同一个（2026-12-28 用户反馈知识点那边多了一个「科目」标签，已统一）；
           科目子页签是在管理科目本身，不需要这个下拉 -->
      <template v-if="sub !== 'subject'">
        <select v-model="subject" class="qz-select adm-subject" aria-label="科目">
          <option v-for="s in subjects" :key="s.code" :value="s.code">{{ s.name }}</option>
        </select>
      </template>
      <div class="adm-actions">
        <!-- ★ 同步索引：scp 直传后点这里；科目改了关键字后也靠它重新归类 -->
        <button type="button" class="c-btn c-btn-line" :disabled="busy" @click="resync">
          <svg class="c-icon" aria-hidden="true"><use href="#i-attach" /></svg>{{ busy ? '同步中…' : '同步索引' }}
        </button>
        <template v-if="sub === 'quiz' || sub === 'recite'">
          <button type="button" class="c-btn c-btn-primary" @click="openEditor(null)">
            <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>上传题库
          </button>
        </template>
        <template v-else-if="sub === 'knowledge'">
          <button type="button" class="c-btn c-btn-primary" @click="pdfInput?.click()">
            <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>上传 PDF
          </button>
          <input ref="pdfInput" type="file" accept="application/pdf" hidden @change="uploadPdf">
          <button type="button" class="c-btn c-btn-line" @click="linkOpen = true">
            <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>添加链接
          </button>
        </template>
        <!-- 科目子页签：新建走弹窗（表单在 SubjectManager 里） -->
        <template v-else-if="sub === 'subject'">
          <button type="button" class="c-btn c-btn-primary" @click="subjectManager?.openCreate()">
            <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>新建科目
          </button>
        </template>
      </div>
    </div>

    <!-- 答题/背诵列表：quiz-card -->
    <div v-if="sub === 'quiz' || sub === 'recite'" id="adm-rows" class="c-stack c-reveal" style="--gap:16px">
      <article v-for="(b, i) in banks" :key="b.id" class="quiz-card">
        <span class="quiz-card-idx" aria-hidden="true">{{ i + 1 }}</span>
        <div class="quiz-card-main">
          <h3 class="quiz-card-name">{{ b.title }}</h3>
          <!-- 上传人：经后台上传的题库记着是哪位管理员传的；直接放文件再同步索引的没有这一项，显示「—」 -->
          <p class="quiz-card-meta">
            <span>{{ subjectName }}</span><span>{{ b.question_count }} 题</span><span>上传：{{ b.uploader_name ?? '—' }}</span><span>更新于 {{ fmtDate(b.updated_at) }}</span>
          </p>
        </div>
        <div class="adm-row-actions">
          <button type="button" class="c-btn c-btn-line c-btn-sm" :aria-label="`编辑 ${b.title}`" @click="openEditor(b)">编辑</button>
          <button type="button" class="c-btn c-btn-sm adm-del" :aria-label="`删除 ${b.title}`" @click="removeBank(b)">删除</button>
        </div>
      </article>
      <p v-if="!banks.length" class="c-body c-muted">这个科目还没有题库。</p>
    </div>

    <!-- 知识点列表 -->
    <div v-else-if="sub === 'knowledge'" id="adm-rows" class="c-stack c-reveal" style="--gap:16px">
      <div v-for="it in knowledge" :key="it.id" class="kn-row">
        <svg class="c-icon" aria-hidden="true"><use :href="it.kind === 'pdf' ? '#i-book' : '#i-link'" /></svg>
        <div class="kn-row-main">
          <b>{{ it.title }}</b>
          <span class="kn-row-meta c-micro c-muted">{{ it.kind === 'pdf' ? 'PDF · ' + sizeText(it.size_bytes) : it.url }} · {{ fmtDate(it.created_at) }}</span>
        </div>
        <!-- 删除按钮按设计稿直接放在 .kn-row 下，不要再包一层 .adm-row-actions：
             那条手机端规则（flex:1 1 100%）是给可换行的 .quiz-card 用的，放进不换行的 .kn-row 会把标题挤成 0 宽 -->
        <button type="button" class="c-btn c-btn-sm adm-del" :aria-label="`删除 ${it.title}`" @click="removeKnowledge(it)">删除</button>
      </div>
      <p v-if="!knowledge.length" class="c-body c-muted">这个科目还没有资料。</p>
    </div>

    <!-- 科目管理：表格；新建 / 编辑在弹窗里 -->
    <SubjectManager v-else ref="subjectManager" @changed="onSubjectsChanged" />

    <!-- 添加链接 -->
    <UiModal v-model:open="linkOpen" title="添加链接">
      <label class="c-field"><span class="c-label">标题</span><input v-model="linkTitle" class="c-input" placeholder="如：热电AI总结"></label>
      <label class="c-field"><span class="c-label">链接</span><input v-model="linkUrl" class="c-input" placeholder="https://…"></label>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="linkOpen = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="addLink">添加</button>
      </template>
    </UiModal>

    <!-- 上传/编辑题库（只有答题 / 背诵子页签会打开它） -->
    <AdminBankEditor v-model:open="editorOpen" :bank="editorBank" :mode="sub === 'recite' ? 'recite' : 'quiz'" :subject="subject" :title="editorTitle" @saved="loadBanks" />
  </section>
</template>
