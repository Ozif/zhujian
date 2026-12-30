<script setup lang="ts">
// @description 学习页（科目中间页）：?mode=quiz|recite|knowledge → 面包屑 + 章节 + 功能 Tab + 科目卡组 + 本地题库卡（答题与背诵模式）
// @see ../../quiz-v2-目录树.md；DOM 平移自 PC 稿 page-hub
// App 形态（__APP_BUILD__）：没有知识点（用户 2026-12-30 定，只留答题 / 背诵两个 Tab）；科目来自本地题库索引（useSubjects.ts）。
//   本机题库的导入与管理都在「题库」页（/app/banks），学习页不放入口卡（用户 2026-12-30 定）
const route = useRoute()
const router = useRouter()
const { subjects, pending, refresh } = useSubjects()
const isApp = __APP_BUILD__

// /hub 是构建时预渲染的（nuxt.config.ts 的 nitro.prerender）：直出的 HTML 和随附的数据是构建那一刻的快照，
// 后台上传题库、新增科目之后不会自动变。水合结束后重取一次，学习页就能显示最新的科目与计数，不用重新构建。
// 必须用 onNuxtReady 而不能是 onMounted：Nuxt 的 refresh() 在水合尚未结束时被调用，会直接采用随附的缓存数据而不发请求；
// 水合标志是在「app:suspense:resolve」之前才复位的，onNuxtReady 正挂在这个事件上，此时重取才会真正请求接口。
// App 没有服务端也没有预渲染，索引由启动插件读入，不需要这一步
if (!__APP_BUILD__) onNuxtReady(() => { refresh() })

const ALL_MODES = ['quiz', 'recite', 'knowledge'] as const
type HubMode = typeof ALL_MODES[number]
const HUB_MODES: readonly HubMode[] = isApp ? ['quiz', 'recite'] : ALL_MODES
const mode = computed<HubMode>(() => (HUB_MODES.includes(route.query.mode as HubMode) ? (route.query.mode as HubMode) : 'quiz'))

const MODE_LABEL: Record<HubMode, string> = { quiz: '答题', recite: '背诵', knowledge: '知识点' }

function setMode(m: HubMode) {
  router.replace({ query: { ...route.query, mode: m } })
}

const localOpen = ref(false)

// 只显示当前模式下有内容的科目：没有题库（知识点模式下没有资料）的科目不出现在列表里
const visibleSubjects = computed(() => subjects.value.filter(s => (s.counts[mode.value]?.bank_count ?? 0) > 0))

// 副标题：共 N 科 · N 套题库 · N 题（当前模式，只统计显示出来的科目）
const totals = computed(() => {
  let banks = 0
  let questions = 0
  for (const s of visibleSubjects.value) {
    const c = s.counts[mode.value]
    banks += c?.bank_count ?? 0
    questions += c?.question_count ?? 0
  }
  return { banks, questions }
})
const summary = computed(() => {
  const list = visibleSubjects.value
  if (!list.length) {
    if (isApp) return '本机还没有题库。到「题库」页导入：可以整科从服务器下载，也可以选本地文件或粘贴 JSON。'
    return '这个模式还没有内容，请先在管理后台上传。'
  }
  if (mode.value === 'knowledge') return `共 ${list.length} 科 · ${totals.value.banks} 份资料。`
  if (isApp) return `共 ${list.length} 科 · ${totals.value.banks} 套题库 · ${totals.value.questions} 题。`
  return `共 ${list.length} 科 · ${totals.value.banks} 套题库 · ${totals.value.questions} 题。点「本地题库」导入存于本机的题卷。`
})

// 标题与描述都用函数式写法，切 Tab 时跟着变。
// 三个模式是同一个页面的三个地址（?mode=…），内容大同小异，规范链接统一指到 /hub，避免被当成三页重复内容
const MODE_INTRO: Record<HubMode, string> = {
  quiz: '按科目在线答题，支持练习、错题、背题三种模式，可逐题作答也可整卷练习',
  recite: '按科目背诵简答题，遮住答案一句一句背，支持全部不遮、隔句遮、全部遮三种遮挡模式',
  knowledge: '按科目查阅知识点资料，PDF 在线下载，外部链接一键跳转',
}
usePageSeo({
  title: () => `${MODE_LABEL[mode.value]} · 选择科目`,
  description: () => {
    const list = visibleSubjects.value
    if (list.length === 0) return `竹简学习台：${MODE_INTRO[mode.value]}。`
    const names: string[] = []
    for (const s of list) names.push(s.name)
    let scale = `共 ${list.length} 科 · ${totals.value.banks} 份资料`
    if (mode.value !== 'knowledge') scale = `共 ${list.length} 科 · ${totals.value.banks} 套题库 · ${totals.value.questions} 题`
    return `${MODE_INTRO[mode.value]}。目前收录${names.join('、')}，${scale}。`
  },
  path: '/hub',
  breadcrumbs: () => [{ name: '首页', path: '/' }, { name: MODE_LABEL[mode.value] }],
})
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="学习 · 科目">
    <div class="c-wrap">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <span aria-current="page" id="hub-crumb">{{ MODE_LABEL[mode] }}</span>
      </nav>

      <div class="gf-chapter">
        <span class="gf-seal" data-kind="zhu" style="--size:40px">贰</span>
        <h1 class="c-h1" id="hub-title">选择科目</h1>
        <p class="c-muted" id="hub-sub">{{ summary }}</p>
      </div>

      <ModeTabs :mode="mode" :modes="HUB_MODES" @change="setMode" />

      <!-- 「加载中…」只在还没有任何数据时出现。水合后的那次重取会让 pending 短暂为 true，
           若此时把网格换成「加载中…」再换回来，重建的网格就错过了入场动效的观察，会一直透明 -->
      <div v-if="pending && !subjects.length" class="c-body c-muted">加载中…</div>
      <div v-else-if="visibleSubjects.length" class="c-grid-3 c-reveal" id="subject-grid">
        <SubjectCard v-for="s in visibleSubjects" :key="s.code" :subject="s" :mode="mode" />
      </div>
      <p v-else class="c-body c-muted">{{ summary }}</p>

      <!-- 网站：单份本地题库（浏览器 localStorage）。App 的题库统一在「题库」页管理，这里不放卡 -->
      <LocalBankCard v-if="!isApp && mode !== 'knowledge'" :mode="mode" @open="localOpen = true" />
      <div class="gf-brush-rule" style="--len:32%" aria-hidden="true" />
    </div>

    <LocalBankModal v-if="!isApp" v-model:open="localOpen" :mode="mode === 'recite' ? 'recite' : 'quiz'" />
  </section>
</template>
