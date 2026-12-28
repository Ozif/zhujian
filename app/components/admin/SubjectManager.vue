<script setup lang="ts">
// @description 题库管理的「科目」子页签：科目表格（序号 / 科目名称 / 文件夹名称 / 题库数 / 创建人）+ 新建 / 编辑弹窗 + 删除
// @see ../../../quiz-v2-目录树.md；接口在 server/api/subjects*，字段规则在 server/utils/subjects.ts
// 科目决定三件事：学习页有哪些科目卡、题库文件名归到哪个科目（关键字）、知识点 PDF 放在哪个目录（科目码）。
// 2026-12-28 用户要求：页面只留表格，「新建科目」是工具栏（与「同步索引」同一行）里的一个按钮，点开在弹窗里填；
// 任何增删改都 emit('changed')，由父组件（BankManager）刷新科目下拉。
// 删除是级联的（用户要求）：科目名下的题库（含 JSON 文件）、知识点资料（含 PDF）一并删除，确认框里会说明
interface SubjectAdminRow {
  code: string
  name: string
  seal: string
  sort: number
  desc: string
  keywords: string[]
  created_by: string | null
  creator_name: string | null
  created_at: number | null
  updated_at: number | null
  counts: Record<string, { bank_count: number; question_count: number }>
}

const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const list = ref<SubjectAdminRow[]>([])
// 正在编辑的科目码；为空表示是在新建
const editingCode = ref('')
const modalOpen = ref(false)
// keywords 在表单里是逗号分隔的一行文本，提交时再拆成数组
const form = reactive({ code: '', name: '', seal: '', keywords: '', intro: '', sort: 0 })
const busy = ref(false)

async function load() { list.value = await $fetch('/api/subjects/list') }
onMounted(load)

/** 把科目填进表单（不传 = 新建的空表单） */
function fillForm(s?: SubjectAdminRow) {
  editingCode.value = s?.code ?? ''
  form.code = s?.code ?? ''
  form.name = s?.name ?? ''
  form.seal = s?.seal ?? ''
  form.keywords = s?.keywords.join('，') ?? ''
  form.intro = s?.desc ?? ''
  form.sort = s?.sort ?? 0
}

/** 工具栏「新建科目」按钮：父组件通过 ref 调它 */
function openCreate() {
  fillForm()
  modalOpen.value = true
}
defineExpose({ openCreate })

/** 表格某一行的「编辑」 */
function openEdit(s: SubjectAdminRow) {
  fillForm(s)
  modalOpen.value = true
}

/** 关键字文本 → 数组：中英文逗号、顿号、空格、换行都算分隔符 */
function keywordsFromText(text: string): string[] {
  return text.split(/[,，、\s]+/).map(k => k.trim()).filter(k => k)
}

/** 题库数 = 答题 + 背诵 */
function bankCount(s: SubjectAdminRow): number {
  return (s.counts.quiz?.bank_count ?? 0) + (s.counts.recite?.bank_count ?? 0)
}
function bankBreakdown(s: SubjectAdminRow): string {
  return `答题 ${s.counts.quiz?.bank_count ?? 0} · 背诵 ${s.counts.recite?.bank_count ?? 0}`
}

/** 前端先拦一道，省得明显不合格的内容也发到接口 */
function validate(): boolean {
  if (!editingCode.value && !/^[a-z][a-z0-9]{0,31}$/.test(form.code.trim())) { toast.push('科目码需为 1～32 位小写字母或数字，且以字母开头', 'err'); return false }
  if (!form.name.trim()) { toast.push('请填写科目名称', 'err'); return false }
  if (Array.from(form.seal.trim()).length !== 1) { toast.push('印章字需是单个汉字', 'err'); return false }
  if (!Number.isInteger(Number(form.sort)) || Number(form.sort) < 0) { toast.push('排序需是不小于 0 的整数', 'err'); return false }
  return true
}

async function submit() {
  if (!validate()) return
  busy.value = true
  try {
    const body = { name: form.name.trim(), seal: form.seal.trim(), keywords: keywordsFromText(form.keywords), intro: form.intro.trim(), sort: Number(form.sort) }
    if (editingCode.value) {
      await $fetch(`/api/subjects/put/${encodeURIComponent(editingCode.value)}`, { method: 'PUT', body })
      toast.push('已保存修改', 'ok')
    } else {
      await $fetch('/api/subjects', { method: 'POST', body: { ...body, code: form.code.trim() } })
      toast.push('已新建科目', 'ok')
    }
    modalOpen.value = false
    await load()
    emit('changed')
  } catch (e: any) { toast.push(e?.data?.statusMessage || '保存失败', 'err') }
  finally { busy.value = false }
}

async function remove(s: SubjectAdminRow) {
  // 删除科目会把它名下的题库、知识点资料一并删掉（文件也删），不可恢复——确认框里把数量说清楚
  const bankTotal = bankCount(s)
  const knowledgeTotal = s.counts.knowledge?.bank_count ?? 0
  if (!confirm(`删除科目「${s.name}」？\n\n科目下的 ${bankTotal} 套题库、${knowledgeTotal} 份资料也会被一并删除，此操作不可逆。`)) return
  try {
    const res = await $fetch(`/api/subjects/delete/${encodeURIComponent(s.code)}`, { method: 'DELETE' })
    toast.push(`已删除科目${res?.banks || res?.knowledge ? `（连带删除 ${res.banks} 套题库、${res.knowledge} 份资料）` : ''}`, 'ok')
    await load()
    emit('changed')
  } catch (e: any) { toast.push(e?.data?.statusMessage || '删除失败', 'err') }
}
</script>

<template>
  <section class="c-card adm-subject-card">
    <h2 class="c-h3">全部科目</h2>
    <div class="adm-wrap">
      <table class="adm-table">
        <thead><tr><th>序号</th><th>科目名称</th><th>文件夹名称</th><th>题库数</th><th>创建人</th><th></th></tr></thead>
        <tbody>
          <tr v-for="(s, i) in list" :key="s.code">
            <td>{{ i + 1 }}</td>
            <td><span class="adm-subject-name"><span class="gf-seal" style="--size:26px">{{ s.seal }}</span><b>{{ s.name }}</b></span></td>
            <td><code>{{ s.code }}</code></td>
            <td>{{ bankCount(s) }} <span class="c-micro c-muted">{{ bankBreakdown(s) }}</span></td>
            <td>{{ s.creator_name ?? '系统' }}</td>
            <td class="adm-row-actions">
              <button type="button" class="c-btn c-btn-line c-btn-sm" :aria-label="`编辑 ${s.name}`" @click="openEdit(s)">编辑</button>
              <button type="button" class="c-btn c-btn-sm adm-del" :aria-label="`删除 ${s.name}`" @click="remove(s)">删除</button>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="6" class="c-muted">还没有科目，点右上角「新建科目」。</td></tr>
        </tbody>
      </table>
    </div>
    <p class="c-micro c-muted adm-subject-foot">「创建人」为「系统」的是首次建库时自带的科目。删除科目会把它名下的题库与资料一并删除，不可恢复。</p>
  </section>

  <!-- 新建 / 编辑科目 -->
  <UiModal v-model:open="modalOpen" :title="editingCode ? '编辑科目' : '新建科目'" width="560px">
    <label class="c-field"><span class="c-label">文件夹名称（科目码）</span>
      <input v-model="form.code" class="c-input" maxlength="32" placeholder="如：gaoshu" spellcheck="false" :disabled="!!editingCode">
      <span class="c-micro c-muted">小写字母或数字、以字母开头。它同时是网址（/quiz/科目码）和知识点目录（data/knowledge/科目码/）的名字，创建后不能改</span>
    </label>
    <label class="c-field"><span class="c-label">科目名称</span><input v-model="form.name" class="c-input" maxlength="30" placeholder="如：高等数学"></label>
    <div class="adm-form-row">
      <label class="c-field"><span class="c-label">印章字</span><input v-model="form.seal" class="c-input" maxlength="2" placeholder="如：数"></label>
      <label class="c-field"><span class="c-label">排序（越小越靠前）</span><input v-model.number="form.sort" class="c-input" type="number" min="0" max="9999" step="1"></label>
    </div>
    <label class="c-field"><span class="c-label">识别关键字</span>
      <input v-model="form.keywords" class="c-input" placeholder="如：高等数学，高数">
      <span class="c-micro c-muted">题库文件名以「科目名称」或任一关键字开头，就归到这个科目；多个用逗号分开。改动后点「同步索引」才会重新归类</span>
    </label>
    <label class="c-field"><span class="c-label">一句话简介（可选）</span><textarea v-model="form.intro" class="c-input" rows="2" maxlength="100" /></label>
    <template #footer>
      <button type="button" class="c-btn c-btn-line" @click="modalOpen = false">取消</button>
      <button type="button" class="c-btn c-btn-primary" :disabled="busy" @click="submit">{{ busy ? '保存中…' : (editingCode ? '保存修改' : '新建科目') }}</button>
    </template>
  </UiModal>
</template>
