<script setup lang="ts">
// @description 移动端底部导航（≤768px 由 design.css 显示）；aria-current 高亮
// @see ../../../quiz-v2-目录树.md；DOM 平移自移动稿 nav.tabbar
// 导航项：网站（主页 / 学习 / 发布 / 后台）与 App（主页 / 学习 / 题库 / 服务器）各一套，见 utils/app-nav.ts
const route = useRoute()
const items = getNav().tabItems
const isCurrent = (to: string) => isNavCurrent(to, route.path)
</script>

<template>
  <nav class="tabbar" aria-label="底部导航">
    <div class="tabbar-in">
      <!-- 后台不对外收录，指向它的链接加 nofollow（App 的导航里没有后台，这个条件自然不成立） -->
      <NuxtLink v-for="it in items" :key="it.tab" :to="it.to" :data-tab="it.tab" :aria-current="isCurrent(it.to) ? 'page' : undefined" :rel="it.to === '/admin' ? 'nofollow' : undefined">
        <svg class="c-icon" aria-hidden="true"><use :href="'#' + it.icon" /></svg>{{ it.label }}
      </NuxtLink>
    </div>
  </nav>
</template>
