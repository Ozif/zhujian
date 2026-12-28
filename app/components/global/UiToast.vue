<script setup lang="ts">
// @description 轻提示渲染器：读 useToast() 的队列并展示。挂在 app.vue（所有布局共用），页面用 useToast().push() 推送
// @see ../../../quiz-v2-目录树.md
const list = useState<ToastItem[]>('ui-toast', () => [])
</script>

<template>
  <Teleport to="body">
    <div class="ui-toast" aria-live="polite">
      <TransitionGroup name="ui-toast-item">
        <div v-for="t in list" :key="t.id" class="ui-toast-item" :class="'is-' + t.kind">{{ t.text }}</div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
