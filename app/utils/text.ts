// @description 文本 → 安全 HTML：把 LaTeX 公式（$...$ / $$...$$）换成 .qz-math 节点，其余文字转义防 XSS；另有 Markdown 渲染
// @see ../quiz-v2-目录树.md；题干/选项/解析/答案都经过这里，QuestionCard / ReciteCard 挂载后用 KaTeX 渲染 .qz-math
// 题库文本是纯文本 + 公式，不需要 Markdown；转义后只插入我们自己生成的节点，天然防注入。更新日志用 renderMarkdown
import { marked } from 'marked'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ESC[c])
}

/**
 * @description 保留换行，转义 HTML，并把公式替换为 <span class="qz-math" data-tex="…">
 * @param text 原始文本
 * @returns 可直接 v-html 的字符串（只含我们生成的节点，安全）
 */
export function withMath(text: string | undefined | null): string {
  if (!text) return ''
  // 先按 $$...$$ 切（独立公式），再在每段里处理 $...$（行内公式）
  const out: string[] = []
  const displayRe = /\$\$([\s\S]+?)\$\$/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = displayRe.exec(text)) !== null) {
    out.push(inline(text.slice(last, m.index)))
    out.push(`<span class="qz-math" data-tex="${escapeAttr(m[1].trim())}" data-display="1"></span>`)
    last = m.index + m[0].length
  }
  out.push(inline(text.slice(last)))
  return out.join('')
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

/** 行内公式处理 + 换行 + 转义 */
function inline(seg: string): string {
  return seg
    .split(/\$([^$\n]+?)\$/g)
    .map((part, i) => (i % 2 === 1
      ? `<span class="qz-math" data-tex="${escapeAttr(part.trim())}"></span>`
      : escapeHtml(part).replace(/\n/g, '<br>')))
    .join('')
}

/**
 * @description Markdown → HTML（版本发布的更新日志用）。内容来自管理员，视为可信；外链统一新开页
 * @param md Markdown 文本
 * @returns HTML 字符串；marked 不可用（SSR 异常）时退化为 <pre>
 */
export function renderMarkdown(md: string | null | undefined): string {
  if (!md) return ''
  try {
    const html = marked.parse(md, { async: false }) as string
    return html.replace(/<a\s/g, '<a target="_blank" rel="noopener noreferrer" ')
  } catch {
    return `<pre>${escapeHtml(md)}</pre>`
  }
}
