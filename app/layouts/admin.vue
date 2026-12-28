<script setup lang="ts">
// @description 后台布局：页头 + 面包屑 + AdminShell（侧栏 + 内容区），无页脚/TabBar；页签状态存 ?tab=
// @see ../../quiz-v2-目录树.md；DOM 平移自设计稿 page-admin（crumbs 在 adm-shell 之上，同在 c-wrap 内）
const route = useRoute()
const router = useRouter()
const tab = computed(() => String(route.query.tab || 'bank'))
function switchTab(t: string) {
  router.replace({ query: { ...route.query, tab: t } })
}
</script>

<template>
  <div class="site">
    <SiteHeader />
    <main id="main" class="site-main">
      <section class="page c-section c-section-compact" aria-label="管理后台">
        <div class="c-wrap">
          <nav class="crumbs" aria-label="面包屑">
            <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
            <span aria-current="page">管理后台</span>
          </nav>
          <AdminShell :tab="tab" @change="switchTab">
            <slot />
          </AdminShell>
        </div>
      </section>
    </main>
  </div>
</template>
