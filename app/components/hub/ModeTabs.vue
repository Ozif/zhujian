<script setup lang="ts">
// @description 功能 Tab：答题 / 背诵 / 知识点（学习页先选功能再出科目卡）
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 div.hub-tabs（role=tablist + aria-selected）
export type HubMode = 'quiz' | 'recite' | 'knowledge'
defineProps<{ mode: HubMode }>()
const emit = defineEmits<{ change: [mode: HubMode] }>()
const tabs: Array<{ key: HubMode; label: string }> = [
  { key: 'quiz', label: '答题' },
  { key: 'recite', label: '背诵' },
  { key: 'knowledge', label: '知识点' },
]
</script>

<template>
  <div class="hub-tabs" role="tablist" aria-label="学习模式">
    <button v-for="t in tabs" :key="t.key" type="button" role="tab" :data-hub-tab="t.key" :aria-selected="mode === t.key" @click="emit('change', t.key)">
      {{ t.label }}
    </button>
  </div>
</template>
