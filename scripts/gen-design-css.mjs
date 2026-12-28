// @description 从两份设计稿的 index.html 内联 <style> 生成 app/assets/css/design.css + IconSprite.vue（自动生成，勿手改）
// @see ../../quiz-v2-目录树.md；运行：node scripts/gen-design-css.mjs
//
// design.css 结构：
//   1. 基础 = PC 稿内联样式原样（PC 稿本身就是响应式的，自带 @media(max-width:767px) 等窄屏规则）
//   2. 末尾 @media (max-width:768px) 块 = 移动稿"顶层"规则中与 PC 顶层同选择器但内容不同的、以及移动稿独有的，
//      外加移动稿自己 @media(max-width:768px) 块内的规则 —— 让窄屏完全按移动稿来
//   3. 剔除设计稿演示专用：.page 路由显隐、.doc-*/.md-body 设计文档页、body[data-snap] 首页吸附开关
//      （首页的 .snap-* 两屏吸附是正式样式，保留；首页模板用 <section id="page-home"> 承接 #page-home 规则）
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(process.cwd(), '..')
const PC_HTML = join(ROOT, '设计稿', '003-PC', '003-水墨竹简', 'index.html')
const MOB_HTML = join(ROOT, '设计稿', '004-移动端', '004-水墨竹简-移动端', 'index.html')
const OUT = join(process.cwd(), 'app', 'assets', 'css', 'design.css')
const SPRITE_OUT = join(process.cwd(), 'app', 'components', 'global', 'IconSprite.vue')

const styleOf = p => readFileSync(p, 'utf-8').match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]

/** 切顶层规则：保留注释作分节；@media 整块保留不拆 */
function parse(css) {
  const out = []
  let buf = ''
  for (let i = 0; i < css.length; i++) {
    const c = css[i]
    if (c === '/' && css[i + 1] === '*') {
      const e = css.indexOf('*/', i)
      if (buf.trim()) { out.push(buf.trim()); buf = '' }
      out.push(css.slice(i, e + 2))
      i = e + 1
      continue
    }
    buf += c
    if (c === '}' && (buf.match(/\{/g) || []).length === (buf.match(/\}/g) || []).length) {
      out.push(buf.trim()); buf = ''
    }
  }
  if (buf.trim()) out.push(buf.trim())
  return out
}
const isComment = r => r.startsWith('/*')
const isMedia = r => /^@media/.test(r)
const selOf = r => r.slice(0, r.indexOf('{')).trim().replace(/\s+/g, ' ')
const bodyOf = r => r.slice(r.indexOf('{') + 1, r.lastIndexOf('}')).trim().replace(/\s+/g, ' ')
/** 拆 @media 块，返回内部规则（带缩进无关） */
const innerRules = r => r.slice(r.indexOf('{') + 1, r.lastIndexOf('}')).match(/[^{}]+\{[^{}]*\}/g) || []

const DROP = /^(\[hidden\]|\.page\b|\.doc-head|\.doc-tabs|\.doc-loading|\.doc-mermaid-note|\.md-body|body\[data-snap)/
const pcAll = parse(styleOf(PC_HTML))
const mobAll = parse(styleOf(MOB_HTML))
const pcRules = pcAll.filter(r => isComment(r) || !DROP.test(r.trim()))

// ---- PC 顶层规则索引（不含 @media 内的）----
const pcTop = new Map()
for (const r of pcAll) {
  if (isComment(r) || isMedia(r) || DROP.test(r.trim())) continue
  pcTop.set(selOf(r), bodyOf(r))
}

// ---- 移动稿差异：只看顶层规则 ----
const mobDiff = []
for (const r of mobAll) {
  if (isComment(r) || isMedia(r) || DROP.test(r.trim())) continue
  const s = selOf(r)
  if (s === ':root' || s === 'main') continue // 这两条在 varsBlock / app.css 单独处理
  if (pcTop.get(s) !== bodyOf(r)) mobDiff.push(r)
}
// ---- 移动稿自己 @media(max-width:768px) 块内的规则 ----
const mobMediaInner = mobAll.filter(r => isMedia(r) && /^@media\s*\(max-width:\s*768px\)/.test(r)).flatMap(innerRules)

// 移动稿 :root 里新增的变量提到顶层（--topbar-h / --tabbar-h / --content-pad）
const mobRoot = mobAll.find(r => selOf(r) === ':root')
const mobVars = mobRoot ? (mobRoot.match(/--(?:topbar-h|tabbar-h|content-pad)\s*:[^;}]+/g) || []).map(v => v.trim()) : []

const header = `/*
 * design.css — 设计稿页面级样式（自动生成，勿手改）
 * 来源：003-PC（PC 稿 index.html 内联 <style>）+ 004-移动端（移动稿内联 <style>）
 * 规则：
 *   1. 基础 = PC 稿内联样式原样（自带响应式）
 *   2. 末尾 @media (max-width:768px) 内 = 移动稿与 PC 不同的顶层规则 + 移动稿独有规则（窄屏覆盖）
 *   3. 已剔除设计稿演示专用：.page 路由显隐、.doc- 与 .md-body 设计文档页、body[data-snap] 首页吸附开关
 *      （本注释内不能出现星号紧跟斜杠的写法，否则注释提前闭合，会吞掉紧随其后的 :root 规则，全站 --gap 失效）
 * 重新生成：node scripts/gen-design-css.mjs
 */

`
const varsBlock = mobVars.length ? `\n/* 移动稿变量（两端都可能引用，放顶层） */\n:root { ${mobVars.join('; ')}; }\n` : ''
const mobBlock = `
/* ===================== 移动端（≤768px）覆盖：来自 004 移动稿 ===================== */
@media (max-width: 768px) {
${mobDiff.map(r => '  ' + r.replace(/\n/g, '\n  ')).join('\n')}
${mobMediaInner.map(r => '  ' + r.trim().replace(/\n/g, '\n  ')).join('\n')}
}
`
let css = header + pcRules.join('\n') + varsBlock + mobBlock
// 资源路径：设计稿写 assets/img/xxx.jpg，项目里图片在 public/img/ → /img/xxx.jpg
css = css.replace(/url\(["']?assets\/img\//g, 'url("/img/')
writeFileSync(OUT, css, 'utf-8')
console.log(`[gen-design-css] design.css：PC ${pcRules.length} 条 + 移动覆盖顶层 ${mobDiff.length} 条 + 移动 @media 内 ${mobMediaInner.length} 条`)

// ---- 图标 sprite：PC 稿里带 style="display:none" 的 <svg> 根节点到最后一个 </symbol> 后的 </svg> ----
const pcHtml = readFileSync(PC_HTML, 'utf-8')
const spriteOpen = pcHtml.indexOf('<svg xmlns="http://www.w3.org/2000/svg" style="display:none"')
if (spriteOpen < 0) throw new Error('[gen-design-css] 未找到图标 sprite 根节点')
const lastSymbol = pcHtml.lastIndexOf('<symbol')
const lastSymbolClose = pcHtml.indexOf('</symbol>', lastSymbol)
if (lastSymbol < 0 || lastSymbolClose < 0) throw new Error('[gen-design-css] 图标 sprite 未找到 symbol')
const spriteClose = pcHtml.indexOf('</svg>', lastSymbolClose) + 6
const sprite = pcHtml.slice(spriteOpen, spriteClose)
writeFileSync(SPRITE_OUT, `<script setup lang="ts">
// @description svg 图标 sprite（自动生成，勿手改）：设计稿 icons.svg 原样内联，在 app.vue 渲染一次
// 页面用法：<svg class="c-icon" aria-hidden="true"><use href="#i-book"/></svg>
// 重新生成：node scripts/gen-design-css.mjs
</script>

<template>
${sprite.split('\n').map(l => '  ' + l).join('\n')}
</template>
`, 'utf-8')
console.log(`[gen-design-css] IconSprite.vue：${(sprite.match(/<symbol/g) || []).length} 个图标`)
