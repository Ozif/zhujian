// @description 设计稿动效的 Nuxt 适配：印章 SVG 生成、题款逐字切分、首屏落章时序、路由切换后重新观察入场动效
// @see ../../quiz-v2-目录树.md
// 来源：设计稿 index.html 内联脚本里的 buildSeals / splitHeroPoem / playHeroAnim（设计稿是静态单页，这些在页面加载时跑一次；
//       Nuxt 是客户端渲染 + 路由切换，需要在挂载和每次路由变化后重跑）
// guofeng.js 本身导出 window.Guofeng = { init, observe, replay, applyTexture }，负责 .is-in 入场与纸纹理

/** 给页面上所有 .gf-seal-svg 生成朱印 SVG（右起竖排，1~2 字 1 列、3 字以上 2 列） */
export function buildSeals(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('.gf-seal-svg').forEach((el) => {
    if (el.querySelector('svg')) return // 已生成过
    const text = el.dataset.seal || el.textContent.trim()
    const n = text.length
    if (!n) return
    const cols = n <= 2 ? 1 : 2
    const rows = Math.ceil(n / cols)
    const NS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('viewBox', '0 0 100 100')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('focusable', 'false')
    const rect = document.createElementNS(NS, 'rect')
    rect.setAttribute('x', '2'); rect.setAttribute('y', '2')
    rect.setAttribute('width', '96'); rect.setAttribute('height', '96')
    rect.setAttribute('rx', '8')
    rect.setAttribute('style', 'fill:var(--gf-seal)')
    svg.appendChild(rect)
    const fontSize = Math.min(100 / cols, 100 / rows) * 0.68
    for (let i = 0; i < n; i++) {
      const col = Math.floor(i / rows) // 传统右起竖排
      const row = i % rows
      const x = 100 - (col + 0.5) * (100 / cols)
      const y = (row + 0.5) * (100 / rows)
      const t = document.createElementNS(NS, 'text')
      t.setAttribute('x', String(x)); t.setAttribute('y', String(y))
      t.setAttribute('text-anchor', 'middle')
      t.setAttribute('dominant-baseline', 'central')
      t.setAttribute('font-size', String(fontSize))
      t.setAttribute('style', 'fill:var(--gf-seal-ink);font-family:var(--gf-font-seal)')
      t.textContent = text[i]
      svg.appendChild(t)
    }
    el.textContent = ''
    el.appendChild(svg)
    svg.style.inlineSize = '100%'
    svg.style.blockSize = '100%'
    svg.style.display = 'block'
  })
}

/** 题款逐字切分（与 guofeng.js splitPoem 同构：每字包 .ch 并编号 --i，供逐字墨晕动画） */
export function splitHeroPoem(el: HTMLElement): void {
  if (el.dataset.split) return
  el.dataset.split = '1'
  let i = 0
  const walk = (node: Node) => {
    Array.prototype.slice.call(node.childNodes).forEach((n: Node) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment()
        for (const ch of n.textContent ?? '') {
          if (!ch.trim()) { frag.appendChild(document.createTextNode(ch)); continue }
          const s = document.createElement('span')
          s.className = 'ch'
          s.style.setProperty('--i', String(i++))
          s.textContent = ch
          frag.appendChild(s)
        }
        n.parentNode?.replaceChild(frag, n)
      } else if (n.nodeType === 1) {
        walk(n)
        if ((n as HTMLElement).tagName === 'P') i += 2 // 行间呼吸
      }
    })
  }
  walk(el)
}

/**
 * @description 首屏动画时序：120ms 后题款逐字墨晕浮现，950ms 后同一组里的印章落章；prefers-reduced-motion 时直接显示
 * @param poem 题款元素；印章取它父元素里的 .gf-seal-svg（PC 稿在 hero 右侧一列，移动稿在卡片右上角，两者都是兄弟关系）
 */
export function playHeroAnim(poem: HTMLElement): void {
  const seal = poem.parentElement?.querySelector<HTMLElement>('.gf-seal-svg') ?? null
  if (!seal) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // 重播：先摘 is-in / gf-stamp / gf-poem，强制回流后按序重放
  poem.classList.remove('is-in', 'gf-poem')
  seal.classList.remove('gf-stamp', 'is-in')
  void poem.offsetWidth
  if (reduce) {
    poem.classList.add('gf-poem', 'is-in')
    seal.classList.add('gf-stamp', 'is-in')
    return
  }
  setTimeout(() => {
    poem.classList.add('gf-poem')
    requestAnimationFrame(() => poem.classList.add('is-in'))
  }, 120)
  setTimeout(() => seal.classList.add('gf-stamp', 'is-in'), 950)
}

declare global {
  interface Window {
    Guofeng?: {
      init: () => void
      observe: (root: Node) => void
      replay: (root?: Node) => void
      applyTexture: () => void
    }
  }
}

/**
 * @description 动态加载 public/guofeng.js（整个页面生命周期只加载一次）
 * 加载失败也正常结束：印章和首屏动画由本文件完成，纸纹理和滚动入场只是锦上添花，页面不能因此卡住
 * @returns guofeng.js 可用（或加载失败）时结束的 Promise，不会 reject
 */
let guofengLoading: Promise<void> | null = null
function loadGuofeng(): Promise<void> {
  if (window.Guofeng) return Promise.resolve()
  if (!guofengLoading) {
    guofengLoading = new Promise((resolve) => {
      const script = document.createElement('script')
      script.src = '/guofeng.js'
      script.onload = () => resolve()
      script.onerror = () => resolve()
      document.head.appendChild(script)
    })
  }
  return guofengLoading
}

/**
 * @description 在 app.vue 调用一次：hydration 结束后加载 guofeng.js 并跑设计稿动效；之后每次路由切换重跑
 * 时序是这里的关键。guofeng.js 会直接改 DOM（把 [data-words] 拆成 span、给可见元素加 is-in），
 * 而 Vue 以自己的虚拟 DOM 为准接管真实 DOM，谁先谁后决定成败：
 *   - guofeng.js 先跑（最初放在 nuxt.config 的 head 里 defer）：Vue 接管时发现文本和 class 都对不上，报 Hydration mismatch；
 *   - Vue 先接管、guofeng.js 后跑：这些是静态节点，接管后 Vue 不再碰它们，外部改 DOM 是安全的。
 * 所以 guofeng.js 不能作为 head script 引入，改为在这里等 hydration 结束后再加载。
 * 「有 JS」标记与暗色恢复这两件首帧前的小事，留在 nuxt.config 的内联脚本里。
 */
export function useGuofeng(): void {
  const route = useRoute()

  /** 跑一轮动效：印章 → 首屏题款 → 纸纹理 → 滚动入场（observe 会顺带处理新增的 [data-words] / .gf-poem） */
  async function run(): Promise<void> {
    await loadGuofeng()
    try {
      buildSeals(document)
      // 首页有 PC / 移动两套 DOM（CSS 二选一显示），题款每一套都要跑：隐藏的那套也要挂上 gf-poem，
      // 否则跨断点切换时它会因 design.css 的 .js .hero-poem:not(.gf-poem){opacity:0} 一直是透明的
      document.querySelectorAll<HTMLElement>('.hero-poem').forEach((poem) => {
        splitHeroPoem(poem)
        playHeroAnim(poem)
      })
      window.Guofeng?.applyTexture()
      window.Guofeng?.observe(document)
    } catch (error) {
      // 动效只是锦上添花，出错不能影响答题等主功能；留在控制台方便排查
      console.warn('[guofeng] 动效执行失败', error)
    }
  }

  // onNuxtReady 是 Nuxt 官方的「hydration 已结束」时机（内部挂 app:suspense:resolve，在空闲回调里执行）
  onNuxtReady(() => {
    watchLateReveals()
    run()
  })

  // 客户端路由切换后，新页面的印章 / 题款 / 入场元素是刚创建的 DOM，需要重跑
  watch(() => route.fullPath, () => {
    nextTick(() => { setTimeout(run, 30) })
  })
}

/** 带入场动效的元素（与 public/guofeng.js 里的 REVEAL 列表保持一致） */
const REVEAL_SELECTOR = '.c-reveal, .c-rule, [data-words], .gf-poem, .gf-ink-in, .gf-stamp, .gf-handscroll, .gf-brush-rule.gf-draw, .gf-ink-spread, .gf-swing, .gf-ribbon, [data-reveal]'

/**
 * @description 兜底「之后才出现」的入场元素：路由切换后固定延时观察一次，抓不到晚于它挂载的 DOM——
 *   接口数据回来才渲染的列表（学习页科目卡）、切换页签时重新创建的区块（本地题库卡、后台题库列表）都属此类，
 *   漏掉的元素会一直停在入场的隐藏态（透明）。这里盯着 DOM 新增节点，带入场类的就补交给 guofeng 观察
 */
function watchLateReveals(): void {
  let scheduled = false
  const observer = new MutationObserver((records) => {
    // 先看这批变动里有没有新出现的入场元素（自身带入场类，或内部带着入场类的元素）；没有就什么都不做
    let hasReveal = false
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue
        const el = node as Element
        if (el.matches(REVEAL_SELECTOR) || el.querySelector(REVEAL_SELECTOR)) {
          hasReveal = true
          break
        }
      }
      if (hasReveal) break
    }
    if (!hasReveal || scheduled) return

    // 一次渲染里的多条变动合并成一次观察，延后一拍等 Vue 把节点挂稳。
    // 对整个文档补观察，而不是只观察新节点：guofeng 的 observe(root) 只查找 root 的后代、不含 root 自身，
    // 而这些区块（后台题库列表、学习页科目卡、本地题库卡）恰恰是容器自己带入场类。
    // guofeng 的拆字 / 印章处理都有幂等保护，已入场的元素也会被跳过，重复观察整个文档是安全的
    scheduled = true
    setTimeout(() => {
      scheduled = false
      window.Guofeng?.observe(document)
    }, 0)
  })
  observer.observe(document.body, { childList: true, subtree: true })
}
