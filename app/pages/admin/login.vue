<script setup lang="ts">
// @description 后台登录：姓名 + 密码 → POST /api/admin/login → 成功跳 /admin。DOM 平移自设计稿 page-adminlogin
// @see ../../quiz-v2-目录树.md；已登录的人打开本页会被 middleware/admin-guest.ts 直接送进后台
definePageMeta({ layout: 'default', middleware: 'admin-guest' })
const { load } = useAdmin()
const toast = useToast()
const form = reactive({ name: '', password: '' })
const busy = ref(false)

async function submit(): Promise<void> {
  busy.value = true
  try {
    await $fetch('/api/admin/login', { method: 'POST', body: form })
    await load()
    await navigateTo('/admin')
  } catch (e: any) {
    toast.push(e?.data?.statusMessage || '登录失败', 'err')
  } finally {
    busy.value = false
  }
}
// 后台不对外收录：页面 noindex，响应头里还有一道 X-Robots-Tag（nuxt.config.ts 的 routeRules）
usePageSeo({ title: '后台登录', description: '竹简学习台管理后台登录页。', noindex: true })
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="后台登录">
    <div class="c-wrap">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <span aria-current="page">后台登录</span>
      </nav>
      <div class="c-card login-card c-reveal">
        <div class="login-head">
          <div><h1 class="c-h2">管理后台登录</h1></div>
          <span class="gf-seal" data-kind="zhu" style="--size:40px" aria-hidden="true">管</span>
        </div>
        <form @submit.prevent="submit">
          <label class="c-field"><span class="c-label">姓名</span>
            <input v-model="form.name" class="c-input" required placeholder="管理员姓名" autocomplete="username"></label>
          <label class="c-field"><span class="c-label">密码</span>
            <input v-model="form.password" class="c-input" type="password" required placeholder="••••••••" autocomplete="current-password"></label>
          <button class="c-btn c-btn-primary" type="submit" :disabled="busy">{{ busy ? '登录中…' : '登录' }}</button>
        </form>
      </div>
    </div>
  </section>
</template>
