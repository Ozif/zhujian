<script setup lang="ts">
// @description 移动端底部导航（≤768px 由 design.css 显示）：主页/学习/发布/后台；aria-current 高亮
// @see ../../../quiz-v2-目录树.md；DOM 平移自移动稿 nav.tabbar
const route = useRoute()
const items = [
  { label: '主页', to: '/', tab: 'home', icon: 'i-home' },
  { label: '学习', to: '/hub', tab: 'hub', icon: 'i-book' },
  { label: '发布', to: '/release', tab: 'publish', icon: 'i-download' },
  { label: '后台', to: '/admin', tab: 'admin', icon: 'i-gear' },
]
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
      <!-- 后台不对外收录，指向它的链接加 nofollow -->
      <NuxtLink v-for="it in items" :key="it.tab" :to="it.to" :data-tab="it.tab" :aria-current="isCurrent(it.to) ? 'page' : undefined" :rel="it.to === '/admin' ? 'nofollow' : undefined">
        <svg class="c-icon" aria-hidden="true"><use :href="'#' + it.icon" /></svg>{{ it.label }}
      </NuxtLink>
    </div>
  </nav>
</template>
