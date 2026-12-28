<script setup lang="ts">
// @description 管理后台：按 ?tab= 渲染六个页签之一（题库/公告/发布/密钥/审计/用户）
// 本页是 CSR（nuxt.config.ts 里 /admin 走 ssr:false），登录守卫 admin-auth 在客户端跑：未登录时由客户端跳到 /admin/login
// 面包屑与 AdminShell 在 layouts/admin.vue 里；本页只输出页签内容。
// WebMCP 的工具不在这里挂：它们在 app.vue 里全站注册，管理类工具凭的是本浏览器保存的 AI 密钥，与是否登录后台无关
// @see ../../quiz-v2-目录树.md
definePageMeta({ layout: 'admin', middleware: 'admin-auth' })
const route = useRoute()

const tab = computed(() => String(route.query.tab || 'bank'))
// 后台不对外收录：页面 noindex，响应头里还有一道 X-Robots-Tag（nuxt.config.ts 的 routeRules），也不进站点地图
usePageSeo({ title: '管理后台', description: '竹简学习台管理后台：题库、公告、发布、密钥、审计与管理员管理。', noindex: true })
</script>

<template>
  <div>
    <BankManager v-if="tab === 'bank'" />
    <NoticeManager v-else-if="tab === 'notice'" />
    <ReleaseManager v-else-if="tab === 'release'" />
    <KeyManager v-else-if="tab === 'key'" />
    <AuditTable v-else-if="tab === 'audit'" />
    <UserManager v-else-if="tab === 'user'" />
  </div>
</template>
