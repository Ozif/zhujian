<script setup lang="ts">
// @description 背诵页：题库下拉 + 句遮三模式（全部不遮/隔句遮/全部遮）+ 重新遮挡 + 上一题/下一题 + 键盘←→ + 滑动翻页
// /recite/local 为本地题库虚拟路由；无进度统计条（用户定稿）；PC 模式按钮在侧栏，移动端在卡下
// 对齐旧站：只取 type=short 的题；再点「隔句遮」翻转奇偶；altStartOdd 跨题延续；记住上次题库
// @see ../../quiz-v2-目录树.md
import type { BankQuestion } from '~/composables/useBanks'

const route = useRoute()
const { isMobile } = useBreakpoint()
const { subjects } = useSubjects()
const toast = useToast()
const subject = computed(() => String(route.params.subject))
const isLocal = subject.value === 'local'
const subjectName = computed(() => subjects.value.find(s => s.code === subject.value)?.name ?? (isLocal ? '本地题库' : subject.value))

const subjectRef = ref(subject.value)
const modeRef = ref<'quiz' | 'recite'>('recite')
const { banks, pending: banksPending } = useBanks(subjectRef, modeRef)
// /recite/local 是本地题库虚拟路由：没有服务端题库列表可等，必须一开始就选中 local
const bankId = ref(isLocal ? 'local' : '')
const { bank: localBank } = useLocalBank('recite')

const questions = ref<BankQuestion[]>([])
const currentTitle = ref('')
const loading = ref(false)
// 科目概况：题库列表已到、第一套题的正文还没回来时显示。服务端直出的 HTML 里就是这一块（h1 + 题库清单），
// 搜索引擎靠它读到这一页是哪一科、有哪些题库。本地题库页没有服务端题库，不显示
const showIntro = computed(() => !isLocal && banks.value.length > 0 && !questions.value.length)
let loadSeq = 0

async function loadBank(id: string): Promise<void> {
  const seq = ++loadSeq
  loading.value = true
  try {
    if (id === 'local') {
      questions.value = (localBank.value?.questions ?? []).filter(q => q.type === 'short')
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
    questions.value = content.questions.filter(q => q.type === 'short')
    currentTitle.value = content.meta.title
    if (import.meta.client) localStorage.setItem(`zhujian.lastBank.recite.${subject.value}`, id)
  } catch {
    if (seq !== loadSeq) return
    questions.value = []
    currentTitle.value = ''
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

const session = useReciteSession(questions)

watch(banks, (list) => {
  if (!list.length || bankId.value) return
  const last = import.meta.client ? localStorage.getItem(`zhujian.lastBank.recite.${subject.value}`) : null
  bankId.value = list.some(b => b.id === last) ? (last as string) : list[0].id
}, { immediate: true })
// immediate 是为了本地路由：它的 bankId 一开始就有值
watch(bankId, async (id) => { if (id) { await loadBank(id); session.current.value = 0 } }, { immediate: true })
watch(() => localBank.value?.importedAt, async () => { if (bankId.value === 'local') { await loadBank('local'); session.current.value = 0 } })

function onModeChange(m: MaskMode) {
  const r = session.setMode(m)
  if (r === 'flipped') toast.push(session.altStartOdd.value ? '本次遮挡第 1、3、5… 句' : '本次遮挡第 2、4、6… 句')
}
function onRemask() {
  session.remask()
  toast.push('已重新遮挡当前题')
}
function onNav(delta: number) {
  session.nav(delta)
}

// 键盘 ← → 翻页（焦点在输入类元素时忽略）
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
  if (e.key === 'ArrowLeft') session.nav(-1)
  else if (e.key === 'ArrowRight') session.nav(1)
}
// 触摸滑动翻页：|dx|≥60 且 |dy|≤50
let touchStart: { x: number; y: number } | null = null
function onTouchStart(e: TouchEvent) {
  const t = e.touches[0]
  touchStart = { x: t.clientX, y: t.clientY }
}
function onTouchEnd(e: TouchEvent) {
  if (!touchStart) return
  const t = e.changedTouches[0]
  const dx = t.clientX - touchStart.x
  const dy = t.clientY - touchStart.y
  touchStart = null
  if (Math.abs(dx) >= 60 && Math.abs(dy) <= 50) session.nav(dx < 0 ? 1 : -1)
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))

// 标题与描述用函数式写法：科目列表是异步取回的，顶层一次性求值会拿到路由里的 code（如 falv）而不是科目名
// 本地题库页的内容只存在用户自己的浏览器里，不收录
usePageSeo({
  title: () => `背诵 · ${subjectName.value}`,
  description: () => {
    if (isLocal) return '本地题库背诵练习：题卷只存在这台设备的浏览器里，不上传到服务器。'
    if (banks.value.length === 0) return `${subjectName.value}的简答题背诵练习。`
    return `${subjectName.value}简答题背诵：共 ${banks.value.length} 套题库，只取其中的简答题，遮住答案一句一句背，支持全部不遮、隔句遮、全部遮三种遮挡模式。`
  },
  noindex: isLocal,
  breadcrumbs: () => [
    { name: '首页', path: '/' },
    { name: '学习', path: '/hub?mode=recite' },
    { name: subjectName.value },
  ],
})
</script>

<template>
  <section class="page c-section c-section-compact" aria-label="背诵">
    <div class="c-wrap" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
      <nav class="crumbs" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <NuxtLink to="/hub?mode=recite">学习</NuxtLink><span class="sep" aria-hidden="true">›</span>
        <span aria-current="page" id="rc-crumb">{{ currentTitle || subjectName }}</span>
      </nav>

      <!-- 移动端顶栏：题库下拉（PC 在侧栏里），与答题页共用 .qz-top -->
      <div v-if="isMobile" class="qz-top">
        <select class="qz-select" :value="bankId" aria-label="选择题库" @change="bankId = ($event.target as HTMLSelectElement).value">
          <option v-if="localBank" value="local">本地题库</option>
          <option v-for="b in banks" :key="b.id" :value="b.id">{{ b.title }}</option>
        </select>
      </div>

      <div class="qz-shell">
        <!-- PC 侧栏 -->
        <aside v-if="!isMobile" class="qz-side" aria-label="题库与遮挡模式">
          <label class="c-field"><span class="c-label">题库</span>
            <span class="qz-selwrap">
              <select class="qz-select" id="rc-bank-sel" :value="bankId" aria-label="选择题库" @change="bankId = ($event.target as HTMLSelectElement).value">
                <option v-if="localBank" value="local">本地题库</option>
                <option v-for="b in banks" :key="b.id" :value="b.id">{{ b.title }}</option>
              </select>
            </span>
          </label>
          <div class="qz-ctrl" style="display:grid;gap:8px;border-top:1px solid var(--line);padding-top:12px">
            <span class="qz-side-label">遮挡</span>
            <ReciteModeSwitch :mode="session.mode.value" @change="onModeChange" @remask="onRemask" />
          </div>
          <div class="qz-ctrl" style="display:grid;gap:8px;border-top:1px solid var(--line);padding-top:12px">
            <span class="qz-side-label">提示</span>
            <p class="c-micro c-muted">点击墨块显现该句，再点一下重新遮住。键盘 ← → 翻页。</p>
          </div>
        </aside>

        <div class="qz-maincol">
          <!-- 题库列表还在路上 -->
          <p v-if="banksPending" class="c-body c-muted">加载题库…</p>
          <!-- 科目概况：列表已到、正文未到。服务端直出的就是这一块，不要改成只在客户端显示 -->
          <div v-else-if="showIntro" class="qz-intro" id="rc-intro">
            <h1 class="c-h2">{{ subjectName }} · 背诵练习</h1>
            <p class="c-body c-muted">
              共 {{ banks.length }} 套题库，只取其中的简答题。遮住答案一句一句背，支持全部不遮、隔句遮、全部遮三种遮挡模式。
            </p>
            <ul class="qz-intro-list">
              <li v-for="b in banks" :key="b.id"><span>{{ b.title }}</span></li>
            </ul>
          </div>
          <!-- 切换题库时正文还在路上 -->
          <p v-else-if="loading" class="c-body c-muted">加载题库…</p>
          <p v-else-if="!questions.length" class="qz-empty c-body c-muted">{{ isLocal ? '还没有本地题库，去学习页导入' : '这个科目还没有背诵题库' }}</p>
          <template v-else>
            <ReciteCard
              :index="session.current.value"
              :total="session.total.value"
              :q="session.question.value"
              :paras="session.paras.value"
              :is-peeked="session.isPeeked"
              :bank-id="bankId"
              @peek="session.togglePeek"
            />
            <!-- 移动端：模式条在卡下 -->
            <ReciteModeSwitch v-if="isMobile" compact :mode="session.mode.value" @change="onModeChange" @remask="onRemask" />
            <div class="qz-actions">
              <button class="c-btn c-btn-line" type="button" id="rc-prev" :disabled="session.current.value === 0" @click="onNav(-1)">上一题</button>
              <span class="rc-pos qz-stat">{{ session.current.value + 1 }} / {{ session.total.value }}</span>
              <button class="c-btn c-btn-primary" type="button" id="rc-next" :disabled="session.current.value >= session.total.value - 1" @click="onNav(1)">下一题</button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>
