<script setup lang="ts">
// @description 答题卡弹窗：一格一题、按题库原顺序排成网格——答过的描红、当前题实心、不在本轮的虚框；点题号跳过去并关掉弹窗。
//   底栏带「清除答题记录」（答过题才出现，点了弹二次确认）。PC 侧栏与手机「练习设置」里只放一个「答题卡」按钮当入口
// @see ../../../quiz-v2-目录树.md；格子沿用设计稿的 .qz-sheet / .qz-cell，按钮复位 / 虚框等补充样式在 app.css「答题卡弹窗」一节
// 2026-12-30 用户要求：答题卡做成弹窗（原先直接铺在侧栏里，236px 宽只能排 4 列、还得套一层滚动条，太挤）；
//   手机端因为「练习设置」已经是底部弹窗，这一层居中显示（UiModal 的 center）；「清除答题记录」也挪进这个弹窗（用户要求）
import type { SheetItem } from '~/composables/useQuizSession'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  items: SheetItem[]
  /** 当前停在 round 的第几题（逐题模式）；全局模式下没有「当前题」，传 -1 */
  currentPos: number
  /** 本题库答过的题数（清除的是整个题库的记录，不限当前筛选） */
  answeredCount: number
}>()
const emit = defineEmits<{
  jump: [originalIndex: number]
  clearAnswers: []
}>()

const grid = ref<HTMLElement | null>(null)

const answeredTotal = computed(() => props.items.filter(it => it.answered).length)

/** 读屏用的状态说明 */
function stateLabel(it: SheetItem): string {
  if (it.pos === props.currentPos) return '当前题'
  return it.answered ? '已答' : '未答'
}

// 题多时弹窗正文要滚动：打开时把当前题那一格滚到中间，一打开就看见自己在哪
watch(open, async (v) => {
  if (!v) return
  await nextTick()
  grid.value?.querySelector('.qz-cell.is-cur')?.scrollIntoView({ block: 'center' })
})

/** 点题号：通知外层跳过去，然后关掉自己（手机端外层会连「练习设置」一起收起） */
function jump(originalIndex: number) {
  emit('jump', originalIndex)
  open.value = false
}
</script>

<template>
  <UiModal v-model:open="open" title="答题卡" width="640px" center>
    <p class="c-micro c-muted">
      <template v-if="items.length">已答 {{ answeredTotal }} / {{ items.length }} · 点题号跳过去 · 虚框的题不在本轮</template>
      <template v-else>当前筛选条件下没有题</template>
    </p>
    <div v-if="items.length" ref="grid" class="qz-sheet qz-answer-sheet-grid" role="group" aria-label="答题卡">
      <button
        v-for="it in items" :key="it.originalIndex" type="button" class="qz-cell"
        :class="{ 'is-done': it.answered, 'is-cur': it.pos === currentPos, 'is-out': it.pos < 0 }"
        :aria-label="`第 ${it.number} 题，${stateLabel(it)}`" :aria-current="it.pos === currentPos ? 'step' : undefined"
        @click="jump(it.originalIndex)"
      >{{ it.number }}</button>
    </div>
    <template #footer>
      <!-- 清除只是通知外层弹二次确认；答题卡不关，确认后格子会实时变回未答，取消也还在答题卡里 -->
      <button v-if="answeredCount" type="button" class="c-btn adm-del qz-answer-sheet-clear" @click="emit('clearAnswers')">清除答题记录（{{ answeredCount }}）</button>
      <button type="button" class="c-btn c-btn-line" @click="open = false">关闭</button>
    </template>
  </UiModal>
</template>
