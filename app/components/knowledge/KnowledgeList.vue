<script setup lang="ts">
// @description 知识点列表：按「PDF 文件」「链接」两组展示；PDF 行下载、链接行跳转新开页。只下载/跳转，不做在线查看
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 section.kn-group > div.kn-list > div.kn-row
interface Item { id: string; kind: 'pdf' | 'link'; title: string; url: string | null; size_bytes: number | null; created_at: number }
const props = defineProps<{ items: Item[] }>()
const pdfs = computed(() => props.items.filter(i => i.kind === 'pdf'))
const links = computed(() => props.items.filter(i => i.kind === 'link'))

function fmtSize(n: number | null): string {
  if (!n) return ''
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB'
  return (n / 1024 / 1024).toFixed(1) + ' MB'
}
function fmtDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/**
 * @description 链接行只显示域名：完整 URL 太长会把标题挤没，且解析失败时退回「外部链接」
 * @param url 后台录入的链接地址
 * @returns 域名（如 feishu.cn）或「外部链接」
 */
function hostOf(url: string | null): string {
  if (!url) return '外部链接'
  try {
    return new URL(url).hostname
  } catch {
    return '外部链接'
  }
}
</script>

<template>
  <div>
    <section class="kn-group" aria-label="PDF 文件">
      <h2 class="c-h3">PDF 文件</h2>
      <div class="kn-list" id="kn-pdfs" style="margin-top:12px">
        <p v-if="!pdfs.length" class="c-body c-muted">暂无 PDF</p>
        <div v-for="it in pdfs" :key="it.id" class="kn-row">
          <svg class="c-icon" aria-hidden="true"><use href="#i-book" /></svg>
          <div class="kn-row-main">
            <b>{{ it.title }}</b>
            <span class="kn-row-meta">PDF{{ it.size_bytes ? ' · ' + fmtSize(it.size_bytes) : '' }} · {{ fmtDate(it.created_at) }}</span>
          </div>
          <a class="c-btn c-btn-line c-btn-sm" :href="`/api/knowledge/download/${encodeURIComponent(it.id)}`" download>
            <svg class="c-icon" aria-hidden="true"><use href="#i-download" /></svg>下载
          </a>
        </div>
      </div>
    </section>

    <section class="kn-group" aria-label="链接" style="margin-top:32px">
      <h2 class="c-h3">链接</h2>
      <div class="kn-list" id="kn-links" style="margin-top:12px">
        <p v-if="!links.length" class="c-body c-muted">暂无链接</p>
        <div v-for="it in links" :key="it.id" class="kn-row">
          <svg class="c-icon" aria-hidden="true"><use href="#i-link" /></svg>
          <div class="kn-row-main">
            <b>{{ it.title }}</b>
            <span class="kn-row-meta">{{ hostOf(it.url) }} · {{ fmtDate(it.created_at) }}</span>
          </div>
          <a class="c-btn c-btn-line c-btn-sm" :href="it.url || '#'" target="_blank" rel="noopener noreferrer">
            <svg class="c-icon" aria-hidden="true"><use href="#i-arrow-right" /></svg>跳转
          </a>
        </div>
      </div>
    </section>
  </div>
</template>
