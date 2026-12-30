<script setup lang="ts">
// @description 移动端底部导航（≤768px 由 design.css 显示）：主页/学习/发布/后台/GitHub；aria-current 高亮
// @see ../../../quiz-v2-目录树.md；DOM 平移自移动稿 nav.tabbar
// GitHub 是外部地址（2026-12-30 用户要求底部导航加一个，地址见 utils/site-links.ts）：按外链新开页渲染，不参与「当前页」高亮
const route = useRoute()
const items = [
  { label: '主页', to: '/', tab: 'home', icon: 'i-home' },
  { label: '学习', to: '/hub', tab: 'hub', icon: 'i-book' },
  { label: '发布', to: '/release', tab: 'publish', icon: 'i-download' },
  { label: '后台', to: '/admin', tab: 'admin', icon: 'i-gear' },
  { label: 'GitHub', to: REPO_URL, tab: 'github', icon: 'i-globe' },
]
const isExternal = (to: string) => to.startsWith('http')
const isCurrent = (to: string) => {
  const p = to.split('?')[0]
  if (p === '/') return route.path === '/'
  if (p === '/admin') return route.path.startsWith('/admin')
  if (p === '/hub') return route.path === '/hub' || /^\/(quiz|recite|knowledge)\//.test(route.path)
  return route.path.startsWith(p)
}
</script>

<template>
  <nav class="tabbar" aria-label="底部导航">
    <div class="tabbar-in">
      <template v-for="it in items" :key="it.tab">
        <!-- 外部地址（GitHub）：新开页打开，不走站内路由 -->
        <a v-if="isExternal(it.to)" :href="it.to" target="_blank" rel="noopener" :data-tab="it.tab">
          <svg class="c-icon" aria-hidden="true"><use :href="'#' + it.icon" /></svg>{{ it.label }}
        </a>
        <!-- 后台不对外收录，指向它的链接加 nofollow -->
        <NuxtLink v-else :to="it.to" :data-tab="it.tab" :aria-current="isCurrent(it.to) ? 'page' : undefined" :rel="it.to === '/admin' ? 'nofollow' : undefined">
          <svg class="c-icon" aria-hidden="true"><use :href="'#' + it.icon" /></svg>{{ it.label }}
        </NuxtLink>
      </template>
    </div>
  </nav>
</template>
