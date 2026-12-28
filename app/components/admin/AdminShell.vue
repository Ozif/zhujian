<script setup lang="ts">
// @description 后台壳：PC 左侧图标导航 adm-side / 移动顶部页签 adm-tabs；发布与用户页签仅超管可见（无权限直接隐藏）
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 nav.adm-side
// 退出入口两种形态都有：PC 在左侧导航末尾；手机在页签条右端、始终可见（页签在它左侧的滚动区里横滚，互不遮挡）
const { isMobile } = useBreakpoint()
const { isSuper, logout } = useAdmin()
defineProps<{ tab: string }>()
const emit = defineEmits<{ change: [tab: string] }>()

// 页签顺序：题库 → 公告 → 发布（仅超管）→ 密钥 → 审计 → 用户（仅超管）。公告是全站显示的内容，所有管理员都能管（与题库同一档）
const tabs = computed(() => {
  const base = [{ key: 'bank', label: '题库', icon: 'i-book' }, { key: 'notice', label: '公告', icon: 'i-bell' }]
  if (isSuper.value) base.push({ key: 'release', label: '发布', icon: 'i-download' })
  return [...base, { key: 'key', label: '密钥', icon: 'i-link' }, { key: 'audit', label: '审计', icon: 'i-receipt' }, { key: 'user', label: '用户', icon: 'i-users' }]
})
</script>

<template>
  <div class="adm-shell" :class="{ 'is-mobile': isMobile }">
    <!-- PC：左侧图标导航 -->
    <nav v-if="!isMobile" class="adm-side" aria-label="后台导航">
      <a v-for="t in tabs" :key="t.key" href="#" :data-adm-tab="t.key" :aria-current="tab === t.key ? 'page' : undefined" @click.prevent="emit('change', t.key)">
        <svg class="c-icon" aria-hidden="true"><use :href="'#' + t.icon" /></svg>{{ t.label }}
      </a>
      <a href="#" class="adm-side-logout" @click.prevent="logout()">
        <svg class="c-icon" aria-hidden="true"><use href="#i-logout" /></svg>退出
      </a>
    </nav>
    <!-- 移动：顶部页签（页签在自己的滚动区里横向滚动）+ 右侧始终可见的「退出」。样式见 app.css 的 .adm-tabs-top -->
    <nav v-else class="adm-tabs adm-tabs-top" aria-label="后台导航">
      <div class="adm-tabs-scroll">
        <button v-for="t in tabs" :key="t.key" type="button" role="tab" :aria-selected="tab === t.key" @click="emit('change', t.key)">{{ t.label }}</button>
      </div>
      <button type="button" class="adm-tabs-logout" @click="logout()">退出</button>
    </nav>
    <div class="adm-main"><slot /></div>
  </div>
</template>
