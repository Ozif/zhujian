<script setup lang="ts">
// @description 首页公告：胶囊形色块里一条从右往左循环滚动的文字（2026-12-28 用户要求）。放在 hero 导语与「喜欢的可以赞赏一下」之间，
//              PC 与手机两套 hero 各放一个。数据见 useNotices.ts（网站：GET /api/notices 服务端取好；App：聚合所有服务器的公告）；没有公告时整块不渲染
// 滚动做法：轨道里放两份一模一样的文字，用 requestAnimationFrame 把轨道整体往左推；
//   第一份完全滑出左缘时，第二份正好走到第一份开始的位置——此刻把位移加上一份文字的宽度，肉眼无缝、循环往复。
//   速度固定（像素 / 秒），所以公告长短不同滚得一样快。首帧从窗口右缘外进入（「从右边往左边滚」）
// 不滚动的情况：系统开了「减弱动态效果」、或者页面没有 JS 时，文字静止显示
// 整个胶囊是一个按钮：点一下弹出公告弹窗，按顺序列出全部公告（2026-12-28 用户要求）；App 里每条前面带来源服务器名
// @see ../../../quiz-v2-目录树.md；样式在 app/assets/css/app.css 的「首页公告」一节
const { notices } = await useNotices()
// 多条公告连成一条，中间用「 ✦ 」隔开；末尾也带一个，循环时首尾之间才有同样的间隔
const items = computed(() => notices.value.map(n => n.content))
const text = computed(() => items.value.join('　✦　') + '　✦　')
const modalOpen = ref(false)

const windowEl = ref<HTMLElement | null>(null)
const trackEl = ref<HTMLElement | null>(null)

onMounted(() => {
  const win = windowEl.value
  const track = trackEl.value
  if (!win || !track) return
  // 减弱动态效果：不滚，文字停在开头（服务端渲染出的轨道默认藏在右侧，这里要拉回来）
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    track.style.transform = 'none'
    return
  }

  const SPEED = 36 // 像素 / 秒
  let textWidth = 0
  let offset = win.clientWidth // 文字的左缘一开始贴着窗口右缘，从右边进来
  let last = 0
  let frame = 0

  // 重量一份文字的宽度。两套 hero（PC / 手机）各有一个本组件，同一时刻只有一套可见：
  // 隐藏的那套量出来是 0；从隐藏变成可见（窗口跨过 768px）时要从头开始，也就是重新从右缘进入
  const measure = () => {
    const width = track.firstElementChild?.getBoundingClientRect().width ?? 0
    if (textWidth === 0 && width > 0) offset = win.clientWidth
    textWidth = width
  }
  const tick = (now: number) => {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
    last = now
    offset -= SPEED * dt
    if (textWidth > 0 && offset <= -textWidth) offset += textWidth
    track.style.transform = `translateX(${offset.toFixed(2)}px)`
    frame = requestAnimationFrame(tick)
  }

  measure()
  // 窗口变宽变窄时重量一次（字体加载完宽度也会变）
  const observer = new ResizeObserver(measure)
  observer.observe(win)
  frame = requestAnimationFrame(tick)
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    observer.disconnect()
  })
})
</script>

<template>
  <template v-if="items.length">
    <button type="button" class="home-notice" aria-haspopup="dialog" :aria-label="`公告：${items.join('；')}（点击查看全部公告）`" @click="modalOpen = true">
      <span class="home-notice-tag">
        <svg class="c-icon" aria-hidden="true"><use href="#i-bell" /></svg>公告
      </span>
      <div ref="windowEl" class="home-notice-window" aria-hidden="true">
        <div ref="trackEl" class="home-notice-track">
          <span class="home-notice-text">{{ text }}</span>
          <span class="home-notice-text">{{ text }}</span>
        </div>
      </div>
    </button>

    <!-- 全部公告（按后台的排序） -->
    <UiModal v-model:open="modalOpen" title="公告" width="520px">
      <ol class="home-notice-list">
        <!-- App 里公告来自多台服务器，每条前面标出来源（网站里没有 source，不渲染） -->
        <li v-for="n in notices" :key="n.id">
          <span v-if="n.source" class="c-chip home-notice-source">{{ n.source }}</span>{{ n.content }}
        </li>
      </ol>
      <template #footer>
        <button type="button" class="c-btn c-btn-primary" @click="modalOpen = false">知道了</button>
      </template>
    </UiModal>
  </template>
</template>
