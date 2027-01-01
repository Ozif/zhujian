<script setup lang="ts">
// @description 答题页：科目由路由决定（/quiz/:subject）；/quiz/local 为本地题库虚拟路由（0 题库数据网络请求）
// PC 挂 QuizSidebar 左侧栏，移动端顶栏齿轮打开 QuizSettings 弹窗；无顶部统计条（用户定稿）
// 对齐旧站：设置点确定才生效 / 显示答案时答错自动入错题 / 提交结果弹窗 / 上次题库记忆
// （旧站的「重新洗牌」按用户要求去掉了，PC 侧栏与手机设置弹窗两端一致；要换一套顺序：把顺序切到「乱序」再点「确定」）
// 2026-12-30 用户要求（练习模式）：本轮题数（20 / 50 / 100 / 自定义 / 全部）+ 答题记录（每答一题存 localStorage，下次进入自动回填）
//   + 答题卡（看哪些题写了、点题号跳过去）+ 清除答题记录。逻辑都在 useQuizSession，这里只接线
// @see ../../quiz-v2-目录树.md
import type { BankQuestion } from '~/composables/useBanks'
import type { QuestionProgress } from '~/composables/useLocalBank'
import type { SubmitStat } from '~/composables/useQuizSession'

const route = useRoute()
const { isMobile } = useBreakpoint()
const subject = computed(() => String(route.params.subject))
const isLocal = subject.value === 'local'
// App 形态（编译期常量）：题库都在本机，没有「单份本地题库」这个概念
const isApp = __APP_BUILD__

const { subjects } = useSubjects()
const subjectName = computed(() => subjects.value.find(s => s.code === subject.value)?.name ?? (isLocal ? '本地题库' : subject.value))
// 科目简介（学习页科目卡上那一句话），科目概况里用
const subjectDesc = computed(() => subjects.value.find(s => s.code === subject.value)?.desc ?? '')

// ---- 题库列表（服务端科目）----
const subjectRef = ref(subject.value)
const modeRef = ref<'quiz' | 'recite'>('quiz')
const { banks, pending: banksPending } = useBanks(subjectRef, modeRef)
// /quiz/local 是本地题库虚拟路由：没有服务端题库列表可等（接口返回空），必须一开始就选中 local
const bankId = ref(isLocal ? 'local' : '')

// ---- 本地题库 ----
const { bank: localBank, progress: localProgress, saveProgress: saveLocal } = useLocalBank('quiz')

// ---- 服务端题库进度：zhujian.serverProgress.quiz = { [bankId]: { [idx]: progress } } ----
const serverProgress = useState<Record<string, Record<string, QuestionProgress>>>('server-progress-quiz', () => ({}))
onMounted(() => {
  try {
    const raw = localStorage.getItem('zhujian.serverProgress.quiz')
    if (raw) serverProgress.value = JSON.parse(raw)
    // 存档整份换过了：当前题库在新对象里可能还没有自己的桶，补建一次
    ensureServerProgress()
  } catch { /* 损坏当作没有 */ }
})
function saveServer(): void {
  if (import.meta.client) localStorage.setItem('zhujian.serverProgress.quiz', JSON.stringify(serverProgress.value))
}

// 没选题库时 progressRef 的占位：没人会往里写（没题可答）
const NO_PROGRESS: Record<string, QuestionProgress> = {}

/**
 * @description 保证当前题库在 serverProgress 里有自己的进度桶（没有就建一个空的）。
 *   切库时与存档整份换掉时各调一次，必须发生在下面 progressRef 被读到之前。
 *   为什么不直接写在 computed 里：原来 getter 写的是 `serverProgress.value[bankId.value] ??= {}`，等于在求值过程中
 *   改自己依赖的响应式数据（触发自己），Vue 3.5 的依赖链会从第二次写入起不再通知订阅者——答题卡计数只在第一次作答时更新、
 *   「加入错题」的按钮文字永远不变（2027-01-02 用户在 App 上报告，桌面版复测时抓到）。只有新题库第一次打开才会触发建桶这一步，
 *   已有答题记录的题库在挂载时整份换进了新对象、getter 不走建桶，所以之前在预览里一直复现不了
 */
function ensureServerProgress(): void {
  const id = bankId.value
  if (!id || id === 'local') return
  serverProgress.value[id] ??= {}
}

// ---- 当前题库正文 ----
const questions = ref<BankQuestion[]>([])
const currentTitle = ref('')
const loading = ref(false)
// 科目概况：题库列表已到、第一套题的正文还没回来时显示。服务端直出的 HTML 里就是这一块（h1 + 题库清单），
// 搜索引擎靠它读到这一页是哪一科、有哪些题库。本地题库页没有服务端题库，不显示
const showIntro = computed(() => !isLocal && banks.value.length > 0 && !questions.value.length)
const totalQuestions = computed(() => {
  let total = 0
  for (const b of banks.value) total += b.question_count
  return total
})
// 题库正文加载序号：切库时旧请求晚到会被丢弃
let loadSeq = 0

async function loadBank(id: string): Promise<void> {
  const seq = ++loadSeq
  loading.value = true
  try {
    if (id === 'local') {
      questions.value = localBank.value?.questions ?? []
      currentTitle.value = localBank.value?.meta.title ?? '本地题库'
      return
    }
    // 网站：请求接口；App：读本机文件（导入时已落盘）。见 composables/useBanks.ts
    const content = await loadBankContent(id)
    if (seq !== loadSeq) return
    if (content instanceof Error) {
      questions.value = []
      currentTitle.value = ''
      return
    }
    questions.value = content.questions
    currentTitle.value = content.meta.title
    // 记住上次题库
    if (import.meta.client) localStorage.setItem(`zhujian.lastBank.quiz.${subject.value}`, id)
  } catch {
    if (seq !== loadSeq) return
    questions.value = []
    currentTitle.value = ''
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

// 进度：本地题库用 useLocalBank 的；服务端题库按 bankId 分桶。这里只读不写（桶由 ensureServerProgress 建，见上面的说明）
const progressRef = computed<Record<string, QuestionProgress>>(() => {
  if (bankId.value === 'local') return localProgress.value
  return serverProgress.value[bankId.value] ?? NO_PROGRESS
})
function saveProgress(): void {
  if (bankId.value === 'local') saveLocal()
  else saveServer()
}

const session = useQuizSession(questions, progressRef, saveProgress)

// 题库列表到了：优先恢复上次题库，否则第一套
watch(banks, (list) => {
  if (!list.length || bankId.value) return
  const last = import.meta.client ? localStorage.getItem(`zhujian.lastBank.quiz.${subject.value}`) : null
  bankId.value = list.some(b => b.id === last) ? (last as string) : list[0].id
}, { immediate: true })

// 切库 → 加载 → 应用设置重建 round（显式链，不靠 watch length）；immediate 是为了本地路由：它的 bankId 一开始就有值
watch(bankId, async (id) => {
  if (!id) return
  // 先给新题库把进度桶建好，再去读 progressRef
  ensureServerProgress()
  await loadBank(id)
  session.applySettings()
}, { immediate: true })
// 本地题库导入后自动刷新
watch(() => localBank.value?.importedAt, async () => {
  if (bankId.value === 'local') { await loadBank('local'); session.applySettings() }
})

// 逐题：当前题
const currentItem = computed(() => session.round.value[session.current.value])
const currentAnswer = computed({
  get: () => (currentItem.value ? (session.answers.value[currentItem.value.originalIndex] ?? '') : ''),
  set: (v: string) => { if (currentItem.value) session.setAnswer(currentItem.value.originalIndex, v) },
})
function answerOf(idx: number): string {
  return session.answers.value[idx] ?? ''
}

function go(delta: number) {
  const next = session.current.value + delta
  if (next < 0 || next >= session.round.value.length) return
  session.current.value = next
}

// ---- 答题卡 ----
/** 答题卡上「当前题」的高亮：逐题模式停在 round 的第几题；全局模式没有当前题 */
const currentPos = computed(() => (session.applied.value.display === 'single' ? session.current.value : -1))
/** 当前这道题在题库里的题号（与答题卡上的数字一致）；顺序抽题且从第 1 题开始时它就等于轮内序号 */
const currentNumber = computed(() => (currentItem.value ? currentItem.value.originalIndex + 1 : 0))
/** 答题卡点题号：先按侧栏 / 弹窗里现在的设置重建本轮，再停到那一题；全局模式下滚到那张卡 */
function onJump(originalIndex: number) {
  session.applySettings()
  session.jumpTo(originalIndex)
  if (session.applied.value.display === 'all') {
    nextTick(() => document.getElementById(`qz-card-${originalIndex}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }
}
/** 练习 + 乱序时一道都没抽到 = 当前筛选下的题全答过了（提示语与「没有题」区分开） */
const allAnswered = computed(() => {
  const s = session.applied.value
  return s.mode === 'practice' && s.order === 'shuf' && session.sheet.value.length > 0 && session.sheet.value.every(it => it.answered)
})

// 背题模式下点「显示答案」的提示
const toast = useToast()
function onReveal(idx: number) {
  const r = session.toggleReveal(idx)
  if (r === 'recite') toast.push('背题模式下答案始终展示')
}

// 提交结果弹窗
const resultOpen = ref(false)
const result = ref<SubmitStat | null>(null)
const TYPE_LABEL: Record<string, string> = { single: '单选', multiple: '多选', gap: '填空', short: '简答' }
function onSubmit() {
  result.value = session.submit()
  resultOpen.value = true
}

const settingsOpen = ref(false)
const clearConfirm = ref(false)
// 清除答题记录的二次确认
const clearAnswersConfirm = ref(false)

// 标题与描述用函数式写法：科目列表是异步取回的，顶层一次性求值会拿到路由里的 code（如 dianqi）而不是科目名
// 本地题库页的内容只存在用户自己的浏览器里，不收录
usePageSeo({
  title: () => `答题 · ${subjectName.value}`,
  description: () => {
    if (isLocal) return '本地题库答题练习：题卷只存在这台设备的浏览器里，不上传到服务器。'
    if (banks.value.length === 0) return `${subjectName.value}的在线答题练习。`
    return `${subjectName.value}在线答题练习：共 ${banks.value.length} 套题库 · ${totalQuestions.value} 题，涵盖单选、多选、填空、简答，支持练习、错题、背题三种模式，可逐题作答也可整卷练习。`
  },
  noindex: isLocal,
  breadcrumbs: () => [
    { name: '首页', path: '/' },
    { name: '学习', path: '/hub?mode=quiz' },
    { name: subjectName.value },
  ],
})
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="答题">
    <div class="c-wrap">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <NuxtLink to="/hub?mode=quiz">学习</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <span aria-current="page" id="qz-crumb">{{ currentTitle || subjectName }}</span>
      </nav>

      <!-- 顶部进度：只显示当前题号与总题数；题库题号与轮内序号不一样时（乱序 / 筛选题型 / 从中间开始）多显示一个「题库第 k 题」，
           与答题卡上的数字对得上；移动端另带题库名与设置齿轮 -->
      <div v-if="session.round.value.length" class="qz-top" role="status" aria-label="进度">
        <span v-if="isMobile" class="qz-bank">{{ currentTitle || '选择题库' }}</span>
        <span class="qz-stat">
          <template v-if="session.applied.value.display === 'single'">第 {{ session.current.value + 1 }} 题<template v-if="currentNumber !== session.current.value + 1">（题库第 {{ currentNumber }} 题）</template> · </template>共 {{ session.round.value.length }} 题
        </span>
        <button v-if="isMobile" class="c-icon-btn" type="button" aria-label="练习设置" @click="settingsOpen = true">
          <svg class="c-icon" aria-hidden="true"><use href="#i-gear" /></svg>
        </button>
      </div>

      <div class="qz-shell">
        <!-- PC 左侧栏 -->
        <QuizSidebar
          v-if="!isMobile"
          v-model:bank-id="bankId"
          :banks="banks"
          :settings="session.applied.value"
          :has-local="isApp ? false : !!localBank"
          :wrong-count="session.wrongCount.value"
          :sheet="session.sheet.value"
          :current-pos="currentPos"
          :answered-count="session.answeredCount.value"
          @update:settings="s => Object.assign(session.draft, s)"
          @apply="session.applySettings()"
          @clear-wrong="clearConfirm = true"
          @clear-answers="clearAnswersConfirm = true"
          @jump="onJump"
        />

        <div class="qz-maincol" id="qz-maincol">
          <!-- 题库列表还在路上 -->
          <p v-if="banksPending" class="c-body c-muted">加载题库…</p>
          <!-- 科目概况：列表已到、正文未到。服务端直出的就是这一块，不要改成只在客户端显示 -->
          <div v-else-if="showIntro" class="qz-intro" id="qz-intro">
            <h1 class="c-h2">{{ subjectName }} · 答题练习</h1>
            <p class="c-body c-muted">
              共 {{ banks.length }} 套题库 · {{ totalQuestions }} 题。<template v-if="subjectDesc">{{ subjectDesc }}</template>支持练习、错题、背题三种模式，可逐题作答，也可整卷练习。
            </p>
            <ul class="qz-intro-list">
              <li v-for="b in banks" :key="b.id"><span>{{ b.title }}</span><span class="c-micro c-muted">{{ b.question_count }} 题</span></li>
            </ul>
          </div>
          <!-- 切换题库时正文还在路上 -->
          <p v-else-if="loading" class="c-body c-muted">加载题库…</p>
          <p v-else-if="!questions.length" class="qz-empty c-body c-muted">
            {{ isLocal ? '还没有本地题库，去学习页导入' : (isApp ? '这个科目在本机还没有题库，去「题库」页导入' : '这个科目还没有题库') }}
          </p>
          <p v-else-if="!session.round.value.length" class="qz-empty c-body c-muted">
            <template v-if="allAnswered">当前筛选下的题都答过了。想从头再来：点「清除答题记录」；想回去看：在答题卡里点题号。</template>
            <template v-else>当前筛选条件下没有题目</template>
          </p>

          <!-- 逐题 -->
          <div v-else-if="session.applied.value.display === 'single'" id="qz-jt">
            <QuestionCard
              :index="session.current.value"
              :q="currentItem.q"
              :option-order="currentItem.optionOrder"
              :model-value="currentAnswer"
              :revealed="!!session.revealed.value[currentItem.originalIndex]"
              :locked="session.applied.value.mode === 'recite'"
              :wrong="session.wrongSet.value.has(currentItem.originalIndex)"
              :bank-id="bankId"
              @update:model-value="currentAnswer = $event"
              @reveal="onReveal(currentItem.originalIndex)"
              @toggle-wrong="session.toggleWrong(currentItem.originalIndex)"
            />

            <div class="qz-actions">
              <button class="c-btn c-btn-line" type="button" :disabled="session.current.value === 0" @click="go(-1)">上一题</button>
              <button v-if="session.applied.value.mode !== 'recite'" class="c-btn c-btn-primary" type="button" @click="onSubmit">提交</button>
              <button class="c-btn c-btn-primary" type="button" :disabled="session.current.value >= session.round.value.length - 1" @click="go(1)">下一题</button>
            </div>
          </div>

          <!-- 全局 -->
          <div v-else id="qz-qj">
            <div class="qz-all" id="qz-all">
              <!-- id 给答题卡跳转用（onJump 滚到这张卡）；number 让紧凑卡上显示题库题号，与答题卡对得上 -->
              <QuestionCard
                v-for="(it, i) in session.round.value" :key="it.originalIndex"
                :id="`qz-card-${it.originalIndex}`"
                compact :index="i" :number="it.originalIndex + 1" :q="it.q" :option-order="it.optionOrder"
                :model-value="answerOf(it.originalIndex)"
                :revealed="!!session.revealed.value[it.originalIndex]"
                :locked="session.applied.value.mode === 'recite'"
                :wrong="session.wrongSet.value.has(it.originalIndex)"
                :bank-id="bankId"
                @update:model-value="session.setAnswer(it.originalIndex, $event)"
                @reveal="onReveal(it.originalIndex)"
                @toggle-wrong="session.toggleWrong(it.originalIndex)"
              />
            </div>
            <div v-if="session.applied.value.mode !== 'recite'" class="qz-submit-row">
              <button class="c-btn c-btn-primary" type="button" @click="onSubmit">交卷</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 移动端设置弹窗 -->
    <QuizSettings
      v-if="isMobile"
      v-model:open="settingsOpen"
      v-model:bank-id="bankId"
      :banks="banks"
      :settings="session.applied.value"
      :has-local="isApp ? false : !!localBank"
      :wrong-count="session.wrongCount.value"
      :sheet="session.sheet.value"
      :current-pos="currentPos"
      :answered-count="session.answeredCount.value"
      @update:settings="s => Object.assign(session.draft, s)"
      @apply="session.applySettings()"
      @clear-wrong="clearConfirm = true"
      @clear-answers="clearAnswersConfirm = true"
      @jump="onJump"
    />

    <!-- 清除答题记录 / 清空错题本的二次确认。都是从侧栏 / 手机「练习设置」（或从里面打开的答题卡弹窗）里点出来的，
         手机上加 center 让它居中显示，不在底部浮层上再叠一个底部浮层 -->
    <UiModal v-model:open="clearAnswersConfirm" title="清除答题记录" center>
      <p class="c-body">
        将清除本题库全部 {{ session.answeredCount.value }} 条答题记录——填过的答案和判过的对错都会删掉，之后所有题都算没答过，下次从头抽题。<template v-if="session.wrongCount.value">错题本里的 {{ session.wrongCount.value }} 道标记不受影响。</template>此操作不可恢复，确定？
      </p>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="clearAnswersConfirm = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="session.clearAnswers(); clearAnswersConfirm = false">清除</button>
      </template>
    </UiModal>

    <!-- 清空错题本二次确认 -->
    <UiModal v-model:open="clearConfirm" title="清空错题本" center>
      <p class="c-body">将移除本题库的全部 {{ session.wrongCount.value }} 道错题标记，答题记录（填过的答案）保留。确定？</p>
      <template #footer>
        <button type="button" class="c-btn c-btn-line" @click="clearConfirm = false">取消</button>
        <button type="button" class="c-btn c-btn-primary" @click="session.clearWrong(); clearConfirm = false">清空</button>
      </template>
    </UiModal>

    <!-- 提交结果弹窗（对齐旧站「榜」印章弹窗） -->
    <UiModal v-model:open="resultOpen" title="本次答题结果">
      <div v-if="result" class="qz-result">
        <p class="c-body">客观题正确率：<b class="c-h2">{{ result.accuracy === null ? '—' : result.accuracy + '%' }}</b></p>
        <table class="adm-table">
          <thead><tr><th>题型</th><th>题数</th><th>已答</th><th>答对</th></tr></thead>
          <tbody>
            <tr v-for="(v, t) in result.byType" :key="t"><td>{{ TYPE_LABEL[t] }}</td><td>{{ v.total }}</td><td>{{ v.answered }}</td><td>{{ v.correct }}</td></tr>
            <tr><td>合计</td><td>{{ result.total }}</td><td>{{ result.answered }}</td><td>{{ result.correct }}</td></tr>
          </tbody>
        </table>
      </div>
      <template #footer>
        <button type="button" class="c-btn c-btn-primary" @click="resultOpen = false">收卷</button>
      </template>
    </UiModal>
  </section>
</template>
