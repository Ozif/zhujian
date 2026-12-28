<script setup lang="ts">
// @description 学生侧默认布局：页头（双形态）+ 内容 + 页脚 + 底部导航（移动端）
// @see ../../quiz-v2-目录树.md；两稿的首页也都带页脚（PC 稿在两屏吸附之后自然露出），所以全站统一渲染页脚
</script>

<template>
  <div class="site">
    <SiteHeader />
    <main id="main" class="site-main">
      <slot />
    </main>
    <SiteFooter />
    <TabBar />
  </div>
</template>
