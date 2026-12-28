// @description 科目种子数据：code / 名称 / 印章字 / 识别关键字（同步索引按文件名前缀匹配科目）
// @see ../quiz-v2-目录树.md「待确认 · 种子科目」—— 改科目只改这一个文件
// 题库文件在 data/quiz 与 data/recite 下是平铺的，没有按科目分目录，所以必须靠文件名前缀识别归属科目
export interface SubjectSeed {
  /** 科目唯一码，同时是路由参数（/quiz/dianqi） */
  code: string
  /** 科目全名 */
  name: string
  /** 印章字（单字） */
  seal: string
  /** 排序，越小越靠前 */
  sort: number
  /** 文件名前缀关键字（任一命中即归此科目） */
  keywords: string[]
  /** 一句话简介（学习页科目卡展示） */
  desc: string
}

export const SUBJECT_SEEDS: SubjectSeed[] = [
  { code: 'dianqi', name: '发电厂电气部分', seal: '电', sort: 1, keywords: ['发电厂电气'], desc: '电气设备、主接线、短路计算、继电保护。' },
  { code: 'falv', name: '电力法律法规', seal: '法', sort: 2, keywords: ['电力法律', '电力法规'], desc: '电力法、供应与使用条例、设施保护。' },
  { code: 'xiandai', name: '线性代数', seal: '数', sort: 3, keywords: ['线性代数'], desc: '行列式、矩阵、向量组与特征值。' },
  // 只有知识点资料、暂无题库的科目：学习页的答题 / 背诵模式会因为没有题库自动把它隐藏
  { code: 'redian', name: '热电转换', seal: '热', sort: 4, keywords: ['热电'], desc: '热电转换资料与 AI 总结。' },
  { code: 'sixiu', name: '思想道德与法治', seal: '思', sort: 5, keywords: ['思想道德与法治'], desc: '理想信念、道德修养与法治素养。' },
  { code: 'wulianwang', name: '物联网', seal: '物', sort: 6, keywords: ['物联网'], desc: '物联网体系结构与行业知识点资料。' },
  { code: 'shengwuzhi', name: '生物质', seal: '生', sort: 7, keywords: ['生物质'], desc: '生物质能知识点与简答背诵。' },
  { code: 'dianlidianzi', name: '电力电子', seal: '力', sort: 8, keywords: ['电力电子'], desc: '电力电子器件与变换电路知识点。' },
]

/**
 * @description 按题库文件名推断所属科目 code
 * @param fileName 题库 JSON 文件名（不含目录）
 * @returns 命中的科目 code；无命中返回 null（同步时记入 errors，不会静默丢弃）
 */
export function matchSubjectByFileName(fileName: string): string | null {
  for (const s of SUBJECT_SEEDS) {
    for (const kw of s.keywords) {
      if (fileName.startsWith(kw)) return s.code
    }
  }
  return null
}
