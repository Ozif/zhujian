<script setup lang="ts">
// @description PC 左侧栏：题库下拉 + 模式(练习/错题/背题) + 本轮题数(练习模式) + 题型筛选 + 题目顺序/选项顺序 + 逐题/全局 + 答题卡(弹窗入口) + 确定 + 清空错题本
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 aside.qz-side；改的是草稿设置，点「确定」才生效（对齐旧站）
// 2026-12-28 用户要求：去掉「重新洗牌」按钮（手机端 QuizSettings 同步去掉，两端功能保持一致）；
//   侧栏布局收紧、限高、内容超出时内部滚动。
//   分组的间距样式写在 app.css 的 .qz-side-quiz 规则里（原来是一段内联 style，内联样式没法从外部调整）
// 2026-12-30 用户要求（练习模式）：加「本轮题数」（20 / 50 / 100 / 自定义 / 全部）与答题卡（看哪些题写了、点题号跳过去），再紧凑一点；
//   答题卡是弹窗，侧栏里只留一个按钮入口（铺在侧栏里太挤），「清除答题记录」也放进答题卡弹窗；手机端 QuizSettings 同步。
import type { BankRow } from '~/composables/useBanks'
import type { QuizSettings, SheetItem } from '~/composables/useQuizSession'

const props = defineProps<{
  banks: BankRow[]
  bankId: string
  settings: QuizSettings
  hasLocal: boolean
  wrongCount: number
  /** 答题卡的数据（当前设置下可能进本轮的题，题库原顺序） */
  sheet: SheetItem[]
  /** 当前停在 round 的第几题；全局模式为 -1 */
  currentPos: number
  /** 本题库答过的题数 */
  answeredCount: number
}>()
const emit = defineEmits<{
  'update:bankId': [id: string]
  'update:settings': [s: QuizSettings]
  apply: []
  clearWrong: []
  clearAnswers: []
  jump: [originalIndex: number]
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

const sheetOpen = ref(false)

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
/** 答题卡点题号：等同于「按现在侧栏里的设置点确定，再停到那一题」 */
function jump(originalIndex: number) {
  emit('update:settings', { ...local, types: [...local.types] })
  emit('jump', originalIndex)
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

    <!-- 短标题 + 短控件的分组用 qz-ctrl-row：标题与控件同一行（标签列固定宽，几行之间对齐），给侧栏省高度 -->
    <div class="qz-ctrl qz-ctrl-row">
      <span class="qz-side-label">模式</span>
      <div class="qz-seg" role="group" aria-label="练习模式">
        <button v-for="m in MODES" :key="m.key" type="button" :aria-pressed="local.mode === m.key" @click="local.mode = m.key">{{ m.label }}</button>
      </div>
    </div>

    <!-- 本轮题数：只有练习模式有（错题 / 背题永远是全部）。乱序时每轮只从没答的题里抽，顺序时从第一道没答的题往后取 -->
    <div v-if="local.mode === 'practice'" class="qz-ctrl">
      <span class="qz-side-label">本轮题数</span>
      <QuizCountPicker v-model:count="local.count" :max="sheet.length" />
    </div>

    <div class="qz-ctrl">
      <span class="qz-side-label">筛选 · 题型</span>
      <div class="qz-filters" aria-label="按题型筛选">
        <label v-for="t in TYPE_LABELS" :key="t.key"><input type="checkbox" :value="t.key" :checked="!local.types.length || local.types.includes(t.key)" @change="toggleType(t.key)">{{ t.label }}</label>
      </div>
      <div class="qz-ctrl-row qz-side-sub">
        <span class="qz-side-label">题目顺序</span>
        <div class="qz-order" role="radiogroup" aria-label="做题顺序">
          <label><input v-model="local.order" type="radio" name="qz-order" value="seq">顺序</label>
          <label><input v-model="local.order" type="radio" name="qz-order" value="shuf">乱序</label>
        </div>
      </div>
      <div class="qz-ctrl-row">
        <span class="qz-side-label">选项顺序</span>
        <div class="qz-order" role="radiogroup" aria-label="选项顺序">
          <label><input v-model="local.optionOrder" type="radio" name="qz-opt-order" value="seq">原序</label>
          <label><input v-model="local.optionOrder" type="radio" name="qz-opt-order" value="shuf">乱序</label>
        </div>
      </div>
    </div>

    <div class="qz-ctrl qz-ctrl-row">
      <span class="qz-side-label">显示</span>
      <div class="qz-seg" role="group" aria-label="显示方式">
        <button type="button" :aria-pressed="local.display === 'single'" @click="local.display = 'single'">逐题</button>
        <button type="button" :aria-pressed="local.display === 'all'" @click="local.display = 'all'">全局</button>
      </div>
    </div>

    <!-- 答题卡入口：弹窗里看哪些题写了、点题号跳过去。括号里带已答数，不打开也能看到进度（用户要求放在「确定」上面） -->
    <button class="c-btn c-btn-line" type="button" @click="sheetOpen = true">答题卡（已答 {{ answeredCount }}）</button>
    <button class="c-btn c-btn-primary" type="button" @click="confirm">确定</button>
    <button v-if="local.mode === 'wrong' && wrongCount" class="c-btn adm-del" type="button" @click="emit('clearWrong')">清空错题本（{{ wrongCount }}）</button>

    <!-- 答题卡弹窗：清除答题记录的入口也在里面（用户要求） -->
    <QuizAnswerSheet
      v-model:open="sheetOpen" :items="sheet" :current-pos="currentPos" :answered-count="answeredCount"
      @jump="jump" @clear-answers="emit('clearAnswers')"
    />
  </aside>
</template>
