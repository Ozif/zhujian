<script setup lang="ts">
// @description 应用根组件：图标 sprite + 布局壳 + 页面 + 全局轻提示 + 赞赏弹窗；路由切换后重启设计稿动效
// <html> 的主题属性 data-gf-theme=ink / data-gf-level=tihua 由 nuxt.config.ts 的 htmlAttrs 设置；
// data-mode（明/暗）由 nuxt.config.ts 里的首帧内联脚本按用户上次的选择设置（不能放进 htmlAttrs，原因见那里的注释）；
// 点击切换与记忆由 public/guofeng.js 负责
useGuofeng()
// WebMCP：公开工具全站每页都挂；管理类工具凭本浏览器保存的 AI 密钥（不再用登录会话）按角色挂。
// 服务端渲染与不支持 WebMCP 的浏览器里自动空转，见 useWebMcp.ts
// App 里不挂（编译期常量，整段不进 App 产物）：WebView 不支持 WebMCP，也没有需要给 AI 用的后台接口
if (!__APP_BUILD__) {
  useWebMcpTools()
  // 读取本浏览器记住的 WebMCP 密钥（没记住过就什么都不做；服务端渲染时空转）
  useWebMcpKey().load()
}
</script>

<template>
  <div>
    <IconSprite />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <UiToast />
    <RewardModal />
  </div>
</template>
