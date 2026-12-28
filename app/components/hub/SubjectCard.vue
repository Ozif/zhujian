<script setup lang="ts">
// @description 科目印章卡：科目名 + 题库数/题目数 + 一句简介 + 印章；知识点模式显示资料数
// @see ../../../quiz-v2-目录树.md；DOM 平移自设计稿 a.c-card.subject-card
import type { SubjectRow } from '~/composables/useSubjects'
const props = defineProps<{ subject: SubjectRow; mode: 'quiz' | 'recite' | 'knowledge' }>()

const stat = computed(() => props.subject.counts[props.mode])
const statText = computed(() => {
  const n = stat.value?.bank_count ?? 0
  if (props.mode === 'knowledge') return `${n} 份资料`
  return `${n} 套题库 · ${stat.value?.question_count ?? 0} 题`
})
const to = computed(() => `/${props.mode}/${props.subject.code}`)
</script>

<template>
  <NuxtLink :to="to" class="c-card subject-card">
    <h3 class="c-h3">{{ subject.name }}</h3>
    <p class="c-micro">{{ statText }}</p>
    <p class="c-body c-muted">{{ subject.desc }}</p>
    <span class="gf-seal" data-kind="zhu" style="--size:36px" aria-hidden="true">{{ subject.seal }}</span>
  </NuxtLink>
</template>
