<script setup lang="ts">
// @description 页头（双形态，CSS 控制）：>768px 渲染 PC 稿 c-nav 横向导航；≤768px 渲染移动稿 topbar 精简栏（导航在底部 TabBar）
// @see ../../../quiz-v2-目录树.md；DOM 平移自两稿 index.html
const route = useRoute()

const pageName = computed(() => getPageName(route.path))

// 导航项：网站（首页 / 学习 / 后台 / 发布）与 App（首页 / 学习 / 题库 / 服务器）各一套，见 utils/app-nav.ts
const navItems = getNav().navItems
const isCurrent = (to: string) => isNavCurrent(to, route.path)

// 明暗切换由 public/guofeng.js 的 site() 负责：它监听 [data-c-mode-toggle] 的点击、翻转 <html data-mode> 并把偏好存到 localStorage('c-mode')。
// 刷新后的「恢复上次的明暗」它不做——那一行在 nuxt.config.ts 的首帧内联脚本里（必须早于样式生效，否则暗色用户会先闪一下亮色）
</script>

<template>
  <!-- 跳到正文 -->
  <a class="c-skip" href="#main">跳到正文</a>

  <!-- 装裱竹条（仅 PC） -->
  <div class="bamboo-strip left" aria-hidden="true" />
  <div class="bamboo-strip right" aria-hidden="true" />

  <!-- PC 页头 -->
  <header class="c-nav site-nav-pc">
    <div class="c-wrap c-nav-in">
      <NuxtLink to="/" class="c-brand"><span class="gf-seal" data-kind="zhu" style="--size:30px">竹</span>竹简学习台</NuxtLink>
      <nav class="c-nav-links" aria-label="主导航">
        <!-- 后台不对外收录，指向它的链接加 nofollow，不让搜索引擎顺着链接把权重传过去 -->
        <NuxtLink v-for="it in navItems" :key="it.to" :to="it.to" :aria-current="isCurrent(it.to) ? 'page' : undefined" :rel="it.to === '/admin' ? 'nofollow' : undefined">{{ it.label }}</NuxtLink>
      </nav>
      <div class="c-nav-actions">
        <button class="c-icon-btn c-mode-toggle" data-c-mode-toggle aria-label="切换明暗">
          <svg class="c-icon i-light"><use href="#i-moon" /></svg>
          <svg class="c-icon i-dark"><use href="#i-sun" /></svg>
        </button>
      </div>
    </div>
  </header>

  <!-- 移动页头 -->
  <header class="topbar site-nav-mobile">
    <div class="topbar-veil" aria-hidden="true" />
    <div class="topbar-in">
      <NuxtLink to="/" class="topbar-brand">
        <span class="gf-seal" data-kind="zhu" style="--size:28px" aria-hidden="true">竹</span>
        <span>竹简学习台</span>
      </NuxtLink>
      <span class="topbar-page">{{ pageName }}</span>
      <button class="c-icon-btn c-mode-toggle" data-c-mode-toggle aria-label="切换明暗">
        <svg class="c-icon i-light"><use href="#i-moon" /></svg>
        <svg class="c-icon i-dark"><use href="#i-sun" /></svg>
      </button>
    </div>
  </header>
</template>
