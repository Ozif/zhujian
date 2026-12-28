<script setup lang="ts">
// @description PC 左侧栏：题库下拉 + 模式(练习/错题/背题) + 题型筛选 + 题目顺序/选项顺序 + 逐题/全局 + 清空错题本 + 确定
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 aside.qz-side；改的是草稿设置，点「确定」才生效（对齐旧站）
// 2026-12-28 用户要求：去掉「重新洗牌」按钮（手机端 QuizSettings 同步去掉，两端功能保持一致）；
//   侧栏布局收紧、限高 80dvh、内容超出时内部滚动。
//   分组的间距样式写在 app.css 的 .qz-side-quiz 规则里（原来是一段内联 style，内联样式没法从外部调整）
import type { BankRow } from '~/composables/useBanks'
import type { QuizSettings } from '~/composables/useQuizSession'

const props = defineProps<{
  banks: BankRow[]
  bankId: string
  settings: QuizSettings
  hasLocal: boolean
  wrongCount: number
}>()
const emit = defineEmits<{
  'update:bankId': [id: string]
  'update:settings': [s: QuizSettings]
  apply: []
  clearWrong: []
}>()

const TYPE_LABELS: Array<{ key: string; label: string }> = [
  { key: 'single', label: '单选' }, { key: 'multiple', label: '多选' }, { key: 'gap', label: '填空' }, { key: 'short', label: '简答' },
]
const MODES: Array<{ key: QuizSettings['mode']; label: string }> = [
  { key: 'practice', label: '练习' }, { key: 'wrong', label: '错题' }, { key: 'recite', label: '背题' },
]
// 本地副本，点确定才 emit
const local = reactive<QuizSettings>({ ...props.settings, types: [...props.settings.types] })
watch(() => props.settings, s => Object.assign(local, { ...s, types: [...s.types] }), { deep: true })

function toggleType(k: string) {
  // 空数组 = 全部题型；点某一题型 = 取消它（其余三种保持勾选）
  const ALL = TYPE_LABELS.map(t => t.key)
  const set = new Set(local.types.length ? local.types : ALL)
  if (set.has(k)) set.delete(k)
  else set.add(k)
  // 全勾 = 空（回到"全部"语义）
  local.types = set.size === ALL.length ? [] : [...set]
}
function confirm() {
  emit('update:settings', { ...local, types: [...local.types] })
  emit('apply')
}
</script>

<template>
  <aside class="qz-side qz-side-quiz" aria-label="题库与模式">
    <label class="c-field"><span class="c-label">题库</span>
      <span class="qz-selwrap">
        <select class="qz-select" :value="bankId" aria-label="选择该科目的题库" @change="emit('update:bankId', ($event.target as HTMLSelectElement).value)">
          <option v-if="hasLocal" value="local">本地题库</option>
          <option v-for="b in banks" :key="b.id" :value="b.id">{{ b.title }}</option>
        </select>
      </span>
    </label>

    <div class="qz-ctrl">
      <span class="qz-side-label">模式</span>
      <div class="qz-seg" role="group" aria-label="练习模式">
        <button v-for="m in MODES" :key="m.key" type="button" :aria-pressed="local.mode === m.key" @click="local.mode = m.key">{{ m.label }}</button>
      </div>
    </div>

    <div class="qz-ctrl">
      <span class="qz-side-label">筛选 · 题型</span>
      <div class="qz-filters" aria-label="按题型筛选">
        <label v-for="t in TYPE_LABELS" :key="t.key"><input type="checkbox" :value="t.key" :checked="!local.types.length || local.types.includes(t.key)" @change="toggleType(t.key)">{{ t.label }}</label>
      </div>
      <span class="qz-side-label qz-side-sub">题目顺序</span>
      <div class="qz-order" role="radiogroup" aria-label="做题顺序">
        <label><input v-model="local.order" type="radio" name="qz-order" value="seq">顺序</label>
        <label><input v-model="local.order" type="radio" name="qz-order" value="shuf">乱序</label>
      </div>
      <span class="qz-side-label qz-side-sub">选项顺序</span>
      <div class="qz-order" role="radiogroup" aria-label="选项顺序">
        <label><input v-model="local.optionOrder" type="radio" name="qz-opt-order" value="seq">原序</label>
        <label><input v-model="local.optionOrder" type="radio" name="qz-opt-order" value="shuf">乱序</label>
      </div>
    </div>

    <div class="qz-ctrl">
      <span class="qz-side-label">显示</span>
      <div class="qz-seg" role="group" aria-label="显示方式">
        <button type="button" :aria-pressed="local.display === 'single'" @click="local.display = 'single'">逐题</button>
        <button type="button" :aria-pressed="local.display === 'all'" @click="local.display = 'all'">全局</button>
      </div>
    </div>

    <button class="c-btn c-btn-primary" type="button" @click="confirm">确定</button>
    <button v-if="local.mode === 'wrong' && wrongCount" class="c-btn adm-del" type="button" @click="emit('clearWrong')">清空错题本（{{ wrongCount }}）</button>
  </aside>
</template>
