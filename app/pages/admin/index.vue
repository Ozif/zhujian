<script setup lang="ts">
// @description 管理后台：按 ?tab= 渲染五个页签之一（题库/发布/密钥/审计/用户）
// 本页是 CSR（nuxt.config.ts 里 /admin 走 ssr:false），登录守卫 admin-auth 在客户端跑：未登录时由客户端跳到 /admin/login
// 面包屑与 AdminShell 在 layouts/admin.vue 里；本页只输出页签内容；WebMCP 管理类工具也只在本页注册
// @see ../../quiz-v2-目录树.md
definePageMeta({ layout: 'admin', middleware: 'admin-auth' })
const route = useRoute()

const tab = computed(() => String(route.query.tab || 'bank'))
// 后台不对外收录：页面 noindex，响应头里还有一道 X-Robots-Tag（nuxt.config.ts 的 routeRules），也不进站点地图
usePageSeo({ title: '管理后台', description: '竹简学习台管理后台：题库、发布、密钥、审计与管理员管理。', noindex: true })

// WebMCP 管理类工具只在本页挂：登录后注册（能进到本页说明已登录），退出或离开后台自动注销；仅超管可用的按角色开关
const { me, isSuper } = useAdmin()
useAdminWebMcpTools(me, isSuper)
</script>

<template>
  <div>
    <BankManager v-if="tab === 'bank'" />
    <ReleaseManager v-else-if="tab === 'release'" />
    <KeyManager v-else-if="tab === 'key'" />
    <AuditTable v-else-if="tab === 'audit'" />
    <UserManager v-else-if="tab === 'user'" />
  </div>
</template>
