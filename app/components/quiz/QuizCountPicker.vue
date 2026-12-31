<script setup lang="ts">
// @description 练习模式的「本轮题数」：20 / 50 / 100 / 自定义 / 全部。PC 侧栏与手机设置弹窗共用这一份（改这里两端都变）。
//   点「自定义」弹一个小窗填数字，取消就什么都不变
// @see ../../../quiz-v2-目录树.md；值就是 QuizSettings.count（'all' 或数字），属于草稿设置，父组件点「确定」时才生效
// 2026-12-30 用户要求：自定义改成弹窗（输入框塞在侧栏里太挤）；手机端因为「练习设置」已经是底部弹窗，这一层居中显示（UiModal 的 center）
import type { QuestionCount } from '~/composables/useQuizSession'

const count = defineModel<QuestionCount>('count', { default: 'all' })
const props = defineProps<{
  /** 当前筛选下一共有多少题（自定义题数的上限） */
  max?: number
}>()

const PRESETS = [20, 50, 100]
/** 第一次点「自定义」时先填的数：故意不与 20 / 50 / 100 重合，否则看不出选的是「自定义」 */
const FIRST_CUSTOM = 30

/** 当前值是不是一个「自定义」的数（不是 'all'，也不是 20 / 50 / 100） */
const isCustom = computed(() => typeof count.value === 'number' && !PRESETS.includes(count.value))

const customOpen = ref(false)
/** 弹窗输入框里的值：type="number" 的 v-model 会自动转成数字，清空时是空字符串 */
const customInput = ref<number | ''>('')
const customInputEl = ref<HTMLInputElement | null>(null)

/** 输入的是不是一个正整数（是才允许点确定） */
const customValid = computed(() => typeof customInput.value === 'number' && Number.isInteger(customInput.value) && customInput.value >= 1)

function pick(choice: number | 'custom' | 'all'): void {
  if (choice === 'all') {
    count.value = 'all'
  } else if (choice === 'custom') {
    // 已经是自定义的数就带着它打开，别让用户重填
    customInput.value = isCustom.value ? count.value : FIRST_CUSTOM
    customOpen.value = true
  } else {
    count.value = choice
  }
}

/** 弹窗里点确定：超过当前筛选下的题数就压到那么多（题不够时抽题逻辑自然会把剩下的全拉出来） */
function confirmCustom(): void {
  if (!customValid.value) return
  let n = customInput.value as number
  if (props.max && props.max >= 1 && n > props.max) n = props.max
  count.value = n
  customOpen.value = false
}

// 弹窗打开后把焦点放进输入框，直接就能打字
watch(customOpen, async (v) => {
  if (!v) return
  await nextTick()
  customInputEl.value?.focus()
})
</script>

<template>
  <div>
    <div class="qz-seg" role="group" aria-label="本轮题数">
      <button v-for="n in PRESETS" :key="n" type="button" :aria-pressed="count === n" @click="pick(n)">{{ n }}</button>
      <button type="button" :aria-pressed="isCustom" @click="pick('custom')">自定义</button>
      <button type="button" :aria-pressed="count === 'all'" @click="pick('all')">全部</button>
    </div>

    <UiModal v-model:open="customOpen" title="自定义题数" width="400px" center>
      <label class="c-field">
        <span class="c-label">本轮做多少题</span>
        <input
          ref="customInputEl" v-model="customInput" class="c-input qz-count-input" type="number" inputmode="numeric"
          min="1" :max="max" placeholder="填一个正整数" aria-label="自定义题数" @keyup.enter="confirmCustom"
        >
      </label>
      <p class="c-micro c-muted">
        <template v-if="max && max >= 1">可填 1 ～ {{ max }}（当前筛选下共 {{ max }} 题）；剩下的题不够数时，就把剩下的全部拉出来</template>
        <template v-else>当前筛选条件下没有题</template>
      </p>
      <template #footer>
        <button type="button" class="c-btn" @click="customOpen = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" :disabled="!customValid" @click="confirmCustom">确定</button>
      </template>
    </UiModal>
  </div>
</template>
