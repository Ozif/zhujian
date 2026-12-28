<script setup lang="ts">
// @description 移动端「练习设置」底部弹窗：与 QuizSidebar 功能一致，只是浮层形态（对应移动稿 qz-settings）
// @see ../../../quiz-v2-目录树.md；答题页顶栏齿轮打开
// 2026-12-28 用户要求：去掉「重新洗牌」按钮，与 PC 侧栏保持一致（两端功能同步）
import type { BankRow } from '~/composables/useBanks'
import type { QuizSettings } from '~/composables/useQuizSession'

const open = defineModel<boolean>('open', { default: false })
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

const TYPE_LABELS = [{ key: 'single', label: '单选' }, { key: 'multiple', label: '多选' }, { key: 'gap', label: '填空' }, { key: 'short', label: '简答' }]
const MODES = [{ key: 'practice', label: '练习' }, { key: 'wrong', label: '错题' }, { key: 'recite', label: '背题' }] as const
const local = reactive<QuizSettings>({ ...props.settings, types: [...props.settings.types] })
watch(() => props.settings, s => Object.assign(local, { ...s, types: [...s.types] }), { deep: true })
watch(open, v => { if (v) Object.assign(local, { ...props.settings, types: [...props.settings.types] }) })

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
  open.value = false
}
</script>

<template>
  <UiModal v-model:open="open" title="练习设置">
    <div class="qz-side qz-side-sheet">
      <label class="c-field"><span class="c-label">题库</span>
        <select class="qz-select" :value="bankId" @change="emit('update:bankId', ($event.target as HTMLSelectElement).value)">
          <option v-if="hasLocal" value="local">本地题库</option>
          <option v-for="b in banks" :key="b.id" :value="b.id">{{ b.title }}</option>
        </select>
      </label>
      <div class="qz-ctrl"><span class="qz-side-label">模式</span>
        <div class="qz-seg"><button v-for="m in MODES" :key="m.key" type="button" :aria-pressed="local.mode === m.key" @click="local.mode = m.key">{{ m.label }}</button></div>
      </div>
      <div class="qz-ctrl"><span class="qz-side-label">题型</span>
        <div class="qz-filters"><label v-for="t in TYPE_LABELS" :key="t.key"><input type="checkbox" :checked="!local.types.length || local.types.includes(t.key)" @change="toggleType(t.key)">{{ t.label }}</label></div>
      </div>
      <div class="qz-ctrl"><span class="qz-side-label">题目顺序</span>
        <div class="qz-order"><label><input v-model="local.order" type="radio" name="qz-order-m" value="seq">顺序</label><label><input v-model="local.order" type="radio" name="qz-order-m" value="shuf">乱序</label></div>
      </div>
      <div class="qz-ctrl"><span class="qz-side-label">选项顺序</span>
        <div class="qz-order"><label><input v-model="local.optionOrder" type="radio" name="qz-oo-m" value="seq">原序</label><label><input v-model="local.optionOrder" type="radio" name="qz-oo-m" value="shuf">乱序</label></div>
      </div>
      <div class="qz-ctrl"><span class="qz-side-label">显示</span>
        <div class="qz-seg"><button type="button" :aria-pressed="local.display === 'single'" @click="local.display = 'single'">逐题</button><button type="button" :aria-pressed="local.display === 'all'" @click="local.display = 'all'">全局</button></div>
      </div>
      <button v-if="local.mode === 'wrong' && wrongCount" type="button" class="c-btn adm-del" @click="emit('clearWrong')">清空错题本（{{ wrongCount }}）</button>
    </div>
    <template #footer>
      <button type="button" class="c-btn c-btn-primary" @click="confirm">确定</button>
    </template>
  </UiModal>
</template>
