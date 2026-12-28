<script setup lang="ts">
// @description 题库页签：子页签（答题/背诵/知识点）+ 搜索 + 上传/编辑/删除/导出 + ★同步索引 + 知识点（上传 PDF / 添加链接）
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 #adm-tab-bank（adm-tabs / adm-toolbar / quiz-card）
const { subjects } = useSubjects()
const toast = useToast()
const sub = ref<'quiz' | 'recite' | 'knowledge'>('quiz')
const subject = ref('dianqi')
const keyword = ref('')
const banks = ref<any[]>([])
const knowledge = ref<any[]>([])
const busy = ref(false)
const resyncReport = ref<any | null>(null)

const editorOpen = ref(false)
const editorBank = ref<any | null>(null)
const editorTitle = ref('')

async function loadBanks() {
  if (sub.value === 'knowledge') {
    knowledge.value = await $fetch('/api/knowledge', { query: { subject: subject.value } })
    return
  }
  banks.value = await $fetch('/api/banks', { query: { subject: subject.value, mode: sub.value } })
}
watch([sub, subject], loadBanks, { immediate: true })

const subjectName = computed(() => subjects.value.find(s => s.code === subject.value)?.name ?? subject.value)
const filtered = computed(() => banks.value.filter(b => !keyword.value || b.title.includes(keyword.value)))
const summary = computed(() => sub.value === 'knowledge' ? `${subjectName.value} · ${knowledge.value.length} 份资料` : `${subjectName.value} · ${filtered.value.length} 套 · ${filtered.value.reduce((a, b) => a + b.question_count, 0)} 题`)

// 题型分布（从索引拿不到，先只显示题数；编辑时能看到详情）
async function resync() {
  if (!confirm('将扫描服务器 data/ 目录，补建缺失索引并清除已删文件的索引。继续？')) return
  busy.value = true
  try {
    resyncReport.value = await $fetch('/api/banks/resync', { method: 'POST' })
    toast.push(`同步完成：新增 ${resyncReport.value.added.length} · 更新 ${resyncReport.value.updated.length} · 清除 ${resyncReport.value.removed.length}`, 'ok')
    await loadBanks()
  } catch (e: any) {
    toast.push(e?.data?.statusMessage || '同步失败', 'err')
  } finally {
    busy.value = false
  }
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
async function exportAll() {
  const all = await Promise.all(filtered.value.map(b => $fetch(`/api/banks/${encodeURIComponent(b.id)}`).catch(() => null)))
  const blob = new Blob([JSON.stringify(all.filter(Boolean), null, 2)], 'application/json')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${subject.value}-${sub.value}-export.json`
  a.click()
  URL.revokeObjectURL(a.href)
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
      <p class="c-muted c-body">{{ summary }}</p>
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
    </div>

    <div class="adm-toolbar">
      <template v-if="sub !== 'knowledge'">
        <select v-model="subject" class="qz-select adm-subject" aria-label="科目">
          <option v-for="s in subjects" :key="s.code" :value="s.code">{{ s.name }}</option>
        </select>
        <div class="adm-search">
          <svg class="c-icon" aria-hidden="true"><use href="#i-search" /></svg>
          <label class="c-sr" for="adm-q">搜索题库</label>
          <input id="adm-q" v-model="keyword" class="c-input" type="search" placeholder="搜索题库名称…">
        </div>
      </template>
      <label v-else class="c-field"><span class="c-label">科目</span>
        <select v-model="subject" class="qz-select"><option v-for="s in subjects" :key="s.code" :value="s.code">{{ s.name }}</option></select>
      </label>
      <div class="adm-actions">
        <!-- ★ 同步索引：scp 直传后点这里 -->
        <button type="button" class="c-btn c-btn-line" :disabled="busy" @click="resync">
          <svg class="c-icon" aria-hidden="true"><use href="#i-attach" /></svg>{{ busy ? '同步中…' : '同步索引' }}
        </button>
        <template v-if="sub !== 'knowledge'">
          <button type="button" class="c-btn c-btn-primary" @click="openEditor(null)">
            <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>上传题库
          </button>
          <button type="button" class="c-btn c-btn-line" @click="exportAll">
            <svg class="c-icon" aria-hidden="true"><use href="#i-download" /></svg>导出全部
          </button>
        </template>
        <template v-else>
          <button type="button" class="c-btn c-btn-primary" @click="pdfInput?.click()">
            <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>上传 PDF
          </button>
          <input ref="pdfInput" type="file" accept="application/pdf" hidden @change="uploadPdf">
          <button type="button" class="c-btn c-btn-line" @click="linkOpen = true">
            <svg class="c-icon" aria-hidden="true"><use href="#i-plus" /></svg>添加链接
          </button>
        </template>
      </div>
    </div>

    <!-- 答题/背诵列表：quiz-card -->
    <div v-if="sub !== 'knowledge'" id="adm-rows" class="c-stack c-reveal" style="--gap:16px">
      <article v-for="(b, i) in filtered" :key="b.id" class="quiz-card">
        <span class="quiz-card-idx" aria-hidden="true">{{ i + 1 }}</span>
        <div class="quiz-card-main">
          <h3 class="quiz-card-name">{{ b.title }}</h3>
          <p class="quiz-card-meta">
            <span>{{ subjectName }}</span><span>{{ b.question_count }} 题</span><span>更新于 {{ fmtDate(b.updated_at) }}</span>
          </p>
        </div>
        <div class="adm-row-actions">
          <button type="button" class="c-btn c-btn-line c-btn-sm" :aria-label="`编辑 ${b.title}`" @click="openEditor(b)">编辑</button>
          <button type="button" class="c-btn c-btn-sm adm-del" :aria-label="`删除 ${b.title}`" @click="removeBank(b)">删除</button>
        </div>
      </article>
      <p v-if="!filtered.length" class="c-body c-muted">没有匹配的题库。</p>
    </div>

    <!-- 知识点列表 -->
    <div v-else id="adm-rows" class="c-stack c-reveal" style="--gap:16px">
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

    <!-- 添加链接 -->
    <UiModal v-model:open="linkOpen" title="添加链接">
      <label class="c-field"><span class="c-label">标题</span><input v-model="linkTitle" class="c-input" placeholder="如：热电AI总结"></label>
      <label class="c-field"><span class="c-label">链接</span><input v-model="linkUrl" class="c-input" placeholder="https://…"></label>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="linkOpen = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="addLink">添加</button>
      </template>
    </UiModal>

    <!-- 上传/编辑题库 -->
    <AdminBankEditor v-model:open="editorOpen" :bank="editorBank" :mode="sub" :subject="subject" :title="editorTitle" @saved="loadBanks" />
  </section>
</template>
