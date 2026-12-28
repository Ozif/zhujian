<script setup lang="ts">
// @description 知识点页：面包屑 + 页头（资料数）+ PDF 文件组 + 链接组；只下载 / 跳转，不渲染正文（用户定稿）
// @see ../../quiz-v2-目录树.md；DOM 平移自 PC 稿 page-knowledge
interface KnowledgeItem { id: string; kind: 'pdf' | 'link'; title: string; url: string | null; size_bytes: number | null; created_at: number }

const route = useRoute()
const { subjects } = useSubjects()
const subject = computed(() => String(route.params.subject))
const subjectName = computed(() => subjects.value.find(s => s.code === subject.value)?.name ?? subject.value)

// useFetch 在服务端就取好数据，首屏直接出列表（不留「加载中…」）；换科目时按 subject 自动重取
const { data: items, pending: loading } = await useFetch<KnowledgeItem[]>('/api/knowledge', { query: { subject }, watch: [subject] })

const summary = computed(() => {
  const list = items.value ?? []
  return `共 ${list.filter(i => i.kind === 'pdf').length} 个文件 · ${list.filter(i => i.kind === 'link').length} 条链接`
})

// 标题与描述用函数式写法：科目列表是异步取回的，顶层一次性求值会拿到路由里的 code（如 falv）而不是科目名。
// 描述里带上资料名，别人搜「电力法规 课堂笔记」这类词时能对上
usePageSeo({
  title: () => `知识点 · ${subjectName.value}`,
  description: () => {
    const list = items.value ?? []
    const pdfs: string[] = []
    const links: string[] = []
    for (const it of list) {
      if (it.kind === 'pdf') pdfs.push(it.title)
      else links.push(it.title)
    }
    const parts: string[] = []
    if (pdfs.length > 0) parts.push(`PDF 文件 ${pdfs.length} 个（${pdfs.join('、')}），可在线下载`)
    if (links.length > 0) parts.push(`外部链接 ${links.length} 条（${links.join('、')}）`)
    if (parts.length === 0) return `${subjectName.value}的知识点资料。`
    return `${subjectName.value}知识点资料：${parts.join('；')}。`
  },
  breadcrumbs: () => [
    { name: '首页', path: '/' },
    { name: '学习', path: '/hub?mode=knowledge' },
    { name: subjectName.value },
  ],
})
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="知识点">
    <div class="c-wrap">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <NuxtLink to="/hub?mode=knowledge">学习</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <span aria-current="page">{{ subjectName }}</span>
      </nav>
      <div class="c-page-head" style="margin-bottom:var(--gap)">
        <h1 class="c-h2">知识点资料</h1>
        <p class="c-muted c-body" id="kn-sub">{{ loading ? '加载中…' : summary }}</p>
      </div>
      <KnowledgeList v-if="!loading" :items="items ?? []" />
      <div class="gf-brush-rule" style="--len:32%" aria-hidden="true" />
    </div>
  </section>
</template>
