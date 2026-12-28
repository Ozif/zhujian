<script setup lang="ts">
// @description 遮挡三模式（全部不遮/隔句遮/全部遮）+ 重新遮挡（换一批）。PC 放侧栏（rc-modes），移动端放卡下（rc-modebar）
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 div.rc-modes / div.rc-modebar
import type { MaskMode } from '~/composables/useReciteSession'
import { MODE_LABEL } from '~/composables/useReciteSession'
withDefaults(defineProps<{ mode: MaskMode; compact?: boolean }>(), { compact: false })
const emit = defineEmits<{ change: [m: MaskMode]; remask: [] }>()
const MODES: MaskMode[] = ['show', 'alt', 'mask']
</script>

<template>
  <div :class="compact ? 'rc-modebar' : 'rc-modes'">
    <button
      v-for="m in MODES" :key="m" type="button" class="c-btn c-btn-line"
      :class="{ 'is-on': mode === m }" :data-rc-mode="m" :aria-pressed="mode === m"
      @click="emit('change', m)"
    >{{ MODE_LABEL[m] }}</button>
    <button v-if="mode === 'alt'" type="button" class="c-btn c-btn-line" @click="emit('remask')">重新遮挡</button>
  </div>
</template>
