// @description 题库结构校验器：后台上传、浏览器本地题库导入、Android App 的本地导入（文件 / 粘贴）三处共用同一份规则
// @see ../../quiz-v2-目录树.md；字段结构按旧站 13 份题库 1479 题核实后编写
// 放在 shared/：前端（app/）与服务端（server/）都要用，且不依赖任何一边。App 导入本地文件时没有服务器可调，必须在本机校验
// 规则来源：旧站 data/quiz/index.json 的 llm_prompt 约定 —— type 仅 single/multiple/gap/short；选择题必有 options+answer；其余必有 answer
// 错误约定：不 throw，返回 { ok, errors[] }，errors 为逐条中文，前端弹窗直接展示

/** 题型白名单 */
export const QUESTION_TYPES = ['single', 'multiple', 'gap', 'short'] as const

export interface BankValidateResult {
  /** 全部通过为 true */
  ok: boolean
  /** 逐条中文错误，形如「第 3 题：answer 不能为空」 */
  errors: string[]
}

/**
 * @description 校验一份题库对象的结构
 * @param parsed JSON.parse 之后的任意值
 * @returns { ok, errors[] }；ok=false 时 errors 至少一条
 */
export function validateBankPayload(parsed: unknown): BankValidateResult {
  const errors: string[] = []

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, errors: ['题库必须是一个 JSON 对象'] }
  }
  const bank = parsed as Record<string, unknown>

  // ---- meta：title 必填 ----
  const meta = bank.meta
  if (typeof meta !== 'object' || meta === null) {
    errors.push('缺少 meta 对象')
  } else {
    const m = meta as Record<string, unknown>
    if (typeof m.title !== 'string' || !m.title.trim()) errors.push('meta.title 不能为空')
    for (const k of ['source', 'note'] as const) {
      if (m[k] !== undefined && m[k] !== '' && typeof m[k] !== 'string') errors.push(`meta.${k} 必须是字符串`)
    }
  }
  if (bank.llm_prompt !== undefined && typeof bank.llm_prompt !== 'string') errors.push('llm_prompt 必须是字符串')

  // ---- questions：非空数组 ----
  const questions = bank.questions
  if (!Array.isArray(questions)) {
    errors.push('questions 必须是数组')
    return { ok: false, errors }
  }
  if (questions.length === 0) errors.push('questions 不能为空')

  // ---- 逐题校验 ----
  for (let i = 0; i < questions.length; i++) {
    const label = `第 ${i + 1} 题`
    const q = questions[i]
    if (typeof q !== 'object' || q === null) {
      errors.push(`${label}：不是对象`)
      continue
    }
    const item = q as Record<string, unknown>

    if (typeof item.title !== 'string' || !item.title.trim()) errors.push(`${label}：title 不能为空`)

    const type = item.type
    if (typeof type !== 'string' || !(QUESTION_TYPES as readonly string[]).includes(type)) {
      errors.push(`${label}：type 非法（仅 single / multiple / gap / short）`)
      continue
    }

    // 选择题：options 为 [{key, text}] 数组，answer 为 key 字符串
    if (type === 'single' || type === 'multiple') {
      const keys = validateOptions(item.options, label, errors)
      const answer = item.answer
      if (typeof answer !== 'string' || !answer.trim()) {
        errors.push(`${label}：选择题 answer 不能为空`)
      } else if (keys.length > 0) {
        // answer 的每个字符都必须是合法选项 key
        for (const ch of answer) {
          if (!keys.includes(ch)) errors.push(`${label}：answer 含不存在的选项 "${ch}"`)
        }
        if (type === 'single' && answer.length !== 1) errors.push(`${label}：单选 answer 只能有一个选项`)
      }
      continue
    }

    // 填空：answer 为非空字符串数组（每空一个元素）或字符串；简答：非空字符串；都不需要 options
    if (type === 'gap') {
      const a = item.answer
      const ok = (Array.isArray(a) && a.length > 0 && a.every(x => typeof x === 'string')) || typeof a === 'string'
      if (!ok) errors.push(`${label}：填空 answer 需为字符串数组（每空一个）或字符串`)
      else if (Array.isArray(a) && a.some(x => !x.trim())) errors.push(`${label}：填空 answer 有空项`)
      else if (!Array.isArray(a) && !(a as string).trim()) errors.push(`${label}：填空 answer 不能为空`)
    } else if (typeof item.answer !== 'string' || !item.answer.trim()) {
      errors.push(`${label}：简答 answer 不能为空`)
    }
  }

  return { ok: errors.length === 0, errors }
}

/**
 * @description 校验选择题 options 数组，返回合法的 key 列表
 * @returns 合法 key 数组；结构错误时返回空数组并写入 errors
 */
function validateOptions(options: unknown, label: string, errors: string[]): string[] {
  if (!Array.isArray(options)) {
    errors.push(`${label}：选择题必须有 options 数组`)
    return []
  }
  if (options.length < 2) {
    errors.push(`${label}：options 至少 2 项`)
    return []
  }
  const keys: string[] = []
  for (let j = 0; j < options.length; j++) {
    const opt = options[j]
    if (typeof opt !== 'object' || opt === null) {
      errors.push(`${label}：第 ${j + 1} 个选项不是对象`)
      continue
    }
    const o = opt as Record<string, unknown>
    if (typeof o.key !== 'string' || !/^[A-Z]$/.test(o.key)) {
      errors.push(`${label}：第 ${j + 1} 个选项 key 非法（需 A-Z 单字母）`)
      continue
    }
    if (typeof o.text !== 'string') {
      errors.push(`${label}：选项 ${o.key} 的 text 必须是字符串`)
      continue
    }
    if (keys.includes(o.key)) {
      errors.push(`${label}：选项 key "${o.key}" 重复`)
      continue
    }
    keys.push(o.key)
  }
  return keys
}

/**
 * @description 题型白名单判断（API 参数校验用）
 * @param t 任意值
 */
export function isLegalQuestionType(t: unknown): t is typeof QUESTION_TYPES[number] {
  return (QUESTION_TYPES as readonly unknown[]).includes(t)
}
