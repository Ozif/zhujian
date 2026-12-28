<script setup lang="ts">
// @description 本地题库卡：答题与背诵模式均显示。未导入 → 打开导入弹窗；已导入 → 显示题库名可进入，右侧「替换」可换一份
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 section#hub-local（已导入态设计稿没有，样式见 app.css .local-bank-loaded）
const props = defineProps<{ mode: 'quiz' | 'recite' }>()
const emit = defineEmits<{ open: [] }>()
// 必须传 getter 而不是 props.mode 的值：学习页切 Tab 只改 URL、组件不重建，传值的话 mode 会停在 setup 时的 'quiz'
const { bank } = useLocalBank(() => props.mode)
const to = computed(() => `/${props.mode}/local`)
</script>

<template>
  <section class="local-bank c-reveal" id="hub-local" aria-labelledby="local-bank-h">
    <div class="local-bank-head">
      <h2 class="c-h3" id="local-bank-h">本地题库</h2>
      <p class="c-micro c-muted">仅存本机 · 不上传</p>
    </div>

    <!-- 已导入：点主体进入练习；「替换」重新打开导入弹窗（已有题库时会先走覆盖确认） -->
    <div v-if="bank" class="c-card entry-card local-bank-loaded">
      <NuxtLink :to="to" class="local-bank-main">
        <svg class="c-icon" aria-hidden="true"><use href="#i-book" /></svg>
        <span class="local-bank-text">
          <b class="c-h3">{{ bank.meta.title }}</b>
          <span class="c-body c-muted">{{ bank.questions.length }} 题 · 点此进入</span>
        </span>
      </NuxtLink>
      <button type="button" class="c-btn c-btn-line c-btn-sm" @click="emit('open')">替换</button>
      <span class="gf-seal-svg" data-seal="仅存本机" style="--size:40px;flex:none" role="img" aria-label="仅存本机印章" />
    </div>

    <button v-else class="c-card entry-card c-card-hover" id="open-local" type="button" style="width:100%;text-align:left;cursor:pointer;font:inherit;color:inherit" @click="emit('open')">
      <span style="display:flex;align-items:center;gap:.75rem">
        <svg class="c-icon" aria-hidden="true"><use href="#i-upload" /></svg>
        <span>
          <b class="c-h3" style="display:block">导入本地题卷</b>
          <span class="c-body c-muted">导入存于本机的 JSON 题卷文件，不上传到任何服务器。</span>
        </span>
        <span class="gf-seal-svg" data-seal="仅存本机" style="--size:40px;margin-left:auto;flex:none" role="img" aria-label="仅存本机印章" />
      </span>
    </button>
  </section>
</template>
