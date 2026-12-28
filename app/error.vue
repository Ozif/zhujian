<script setup lang="ts">
// @description 全站错误页（404 / 500 等）：替代 Nuxt 自带的英文错误页。带 noindex，搜索引擎不会把错误页收录进去
// @see ../../quiz-v2-目录树.md；Nuxt 出错时用本文件替换整个 app.vue，所以这里没有布局、页头页脚，样式类（c-wrap / gf-chapter / c-btn）仍然可用
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()

const notFound = computed(() => props.error.statusCode === 404)
const title = computed(() => (notFound.value ? '页面不存在' : '页面出错了'))
const detail = computed(() => {
  if (notFound.value) return '你访问的页面不存在，或者已经被移动到了别的地址。'
  return '服务器开了个小差，请稍后再试。'
})

usePageSeo({
  title: () => title.value,
  description: () => detail.value,
  // 规范链接指向出错的那个地址（没有记录时退回首页）；错误页是 noindex，这个值只是让标签齐全
  path: () => props.error.url || '/',
  noindex: true,
})

function backHome(): void {
  clearError({ redirect: '/' })
}
</script>

<template>
  <section class="c-section c-section-compact" aria-label="错误页">
    <div class="c-wrap">
      <div class="gf-chapter">
        <h1 class="c-h1">{{ title }}</h1>
        <p class="c-muted">{{ detail }}</p>
      </div>
      <div class="c-row" style="margin-top:var(--gap)">
        <button class="c-btn c-btn-primary" type="button" @click="backHome">回到首页</button>
      </div>
      <p class="c-micro c-muted" style="margin-top:12px">错误码 {{ error.statusCode }}</p>
    </div>
  </section>
</template>
