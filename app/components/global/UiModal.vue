<script lang="ts">
// 叠层用的 z-index 计数：模块级变量，所有 UiModal 实例共用。弹窗按打开先后拿递增的 z-index，后开的盖在先开的上面。
// 不能靠 DOM 顺序判断谁在上面：Vue 的 Teleport 把内容插到各自的「锚点」前面，锚点按模板位置排，
// 从另一个弹窗里再打开的弹窗不一定排在 body 最后（2026-12-30 手机端实测：「练习设置」里打开的答题卡，
// 排在页面级的「清除答题记录」确认框后面，确认框被盖住、Esc 也关错了层）
let modalZSeq = 100
</script>

<script setup lang="ts">
// @description 弹窗骨架：PC 居中卡 / 移动底部浮层（85dvh，可下滑关闭）。一套组件两形态
// @see ../../../quiz-v2-目录树.md；Esc 关闭、点遮罩关闭、focus trap 简化版（聚焦弹窗）
// 2026-12-30 用户要求：从底部浮层里再弹出来的一层（手机端「练习设置」上开「答题卡」/ 自定义题数）在手机上也居中，
//   不要底部浮层叠底部浮层——于是加 center 开关；另外叠了两层以上时 Esc 只关最上面那层（按 z-index 判断，见文件顶部）
const { isMobile } = useBreakpoint()
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  title: string
  width?: string
  /** 手机端也用居中卡、不用底部浮层形态。用在「底部浮层上再弹一层」的场景 */
  center?: boolean
}>()
const emit = defineEmits<{ close: [] }>()

/** 是否按「底部浮层」形态渲染：手机端、且没有指定 center */
const asSheet = computed(() => isMobile.value && !props.center)

/** 本弹窗的层级：打开时从 100 往上数，后打开的更大 */
const zIndex = ref(100)
watch(open, (v) => {
  if (v) zIndex.value = ++modalZSeq
})

function close() {
  open.value = false
  emit('close')
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !open.value) return
  // 叠了多个弹窗时只关最上面那个：比较所有开着的弹窗的 z-index，自己不是最大的就不动
  let top = 100
  for (const el of document.querySelectorAll<HTMLElement>('.ui-modal-root')) top = Math.max(top, Number(el.style.zIndex) || 100)
  if (zIndex.value < top) return
  close()
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="ui-modal">
      <div v-if="open" class="ui-modal-root" :class="{ 'is-mobile': asSheet }" :style="{ zIndex }">
        <div class="ui-modal-mask" @click="close" />
        <div class="ui-modal" role="dialog" aria-modal="true" :aria-label="title" :style="!asSheet && width ? { maxWidth: width } : undefined">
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
