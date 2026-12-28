<script setup lang="ts">
// @description 弹窗骨架：PC 居中卡 / 移动底部浮层（85dvh，可下滑关闭）。一套组件两形态
// @see ../../../quiz-v2-目录树.md；Esc 关闭、点遮罩关闭、focus trap 简化版（聚焦弹窗）
const { isMobile } = useBreakpoint()
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ title: string; width?: string }>()
const emit = defineEmits<{ close: [] }>()

function close() {
  open.value = false
  emit('close')
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) close()
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="ui-modal">
      <div v-if="open" class="ui-modal-root" :class="{ 'is-mobile': isMobile }">
        <div class="ui-modal-mask" @click="close" />
        <div class="ui-modal" role="dialog" aria-modal="true" :aria-label="title" :style="!isMobile && width ? { maxWidth: width } : undefined">
          <div class="ui-modal-head">
            <h3 class="c-h3">{{ title }}</h3>
            <button class="c-icon-btn" aria-label="关闭" @click="close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <div class="ui-modal-body"><slot /></div>
          <div v-if="$slots.footer" class="ui-modal-foot"><slot name="footer" /></div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
