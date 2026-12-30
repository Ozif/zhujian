<script setup lang="ts">
// @description 功能 Tab：答题 / 背诵 / 知识点（学习页先选功能再出科目卡）
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 div.hub-tabs（role=tablist + aria-selected）
// 可选 prop modes：要显示哪些 Tab（App 里没有知识点，学习页只传答题 / 背诵）；不传就是三个
// 可选 prop label：这组 Tab 的无障碍名称（读屏用）；不传就是「学习模式」
export type HubMode = 'quiz' | 'recite' | 'knowledge'
const props = defineProps<{ mode: HubMode; modes?: readonly HubMode[]; label?: string }>()
const emit = defineEmits<{ change: [mode: HubMode] }>()
const ALL_TABS: Array<{ key: HubMode; label: string }> = [
  { key: 'quiz', label: '答题' },
  { key: 'recite', label: '背诵' },
  { key: 'knowledge', label: '知识点' },
]
const tabs = computed(() => (props.modes ? ALL_TABS.filter(t => props.modes!.includes(t.key)) : ALL_TABS))
</script>

<template>
  <div class="hub-tabs" role="tablist" :aria-label="label ?? '学习模式'">
    <button v-for="t in tabs" :key="t.key" type="button" role="tab" :data-hub-tab="t.key" :aria-selected="mode === t.key" @click="emit('change', t.key)">
      {{ t.label }}
    </button>
  </div>
</template>
