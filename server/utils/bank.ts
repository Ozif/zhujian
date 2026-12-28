// @description 题库 JSON 正文与 PDF 文件的读写层：data/ 下的文件是唯一真源，本文件是它唯一的读写口
// @see ../quiz-v2-目录树.md；写路径事务语义：先写文件后写库，入库失败删文件补偿
// 错误约定：失败返回 Error 实例，不 throw；API 编排层用 instanceof Error 分支后转 createError
import { join, resolve, sep } from 'node:path'
import { promises as fsp } from 'node:fs'

// data 根目录：所有题库/知识点文件必须落在它下面
export const DATA_ROOT = join(process.cwd(), 'data')

/**
 * @description 把相对 data/ 的路径解析为安全的绝对路径（防路径穿越）
 * @param relativePath 相对路径，如 quiz/线性代数_ch一.json
 * @returns 绝对路径；越界返回 Error 实例
 */
export function resolveDataPath(relativePath: string): string | Error {
  const abs = resolve(DATA_ROOT, relativePath)
  if (!abs.startsWith(DATA_ROOT + sep)) return new Error(`非法路径：${relativePath}`)
  return abs
}

/**
 * @description 读取题库正文 JSON（打开某套题时才读，全站唯一的正文读口）
 * @param filePath banks.file_path（相对 data/）
 * @returns 解析后的题库对象；失败返回 Error 实例
 */
export async function readBankJson(filePath: string): Promise<Record<string, unknown> | Error> {
  const abs = resolveDataPath(filePath)
  if (abs instanceof Error) return abs
  try {
    return JSON.parse(await fsp.readFile(abs, 'utf-8')) as Record<string, unknown>
  } catch {
    return new Error(`题库文件读取失败：${filePath}`)
  }
}

/**
 * @description 写题库 JSON（管理员上传/编辑；目录不存在则递归创建）
 * @param filePath 目标相对路径
 * @param content 题库对象（2 空格缩进，UTF-8）
 * @returns 成功返回 null；失败返回 Error 实例（调用方据此做补偿删除）
 */
export async function writeBankJson(filePath: string, content: unknown): Promise<Error | null> {
  const abs = resolveDataPath(filePath)
  if (abs instanceof Error) return abs
  try {
    await fsp.mkdir(abs.slice(0, abs.lastIndexOf(sep)), { recursive: true })
    await fsp.writeFile(abs, JSON.stringify(content, null, 2), 'utf-8')
    return null
  } catch {
    return new Error(`题库文件写入失败：${filePath}`)
  }
}

/**
 * @description 删除题库 JSON（管理员删除、上传补偿；文件不存在视为已删除）
 * @param filePath 目标相对路径
 * @returns 成功返回 null；失败返回 Error 实例
 */
export async function deleteBankJson(filePath: string): Promise<Error | null> {
  const abs = resolveDataPath(filePath)
  if (abs instanceof Error) return abs
  try {
    await fsp.unlink(abs)
    return null
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null
    return new Error(`题库文件删除失败：${filePath}`)
  }
}

/**
 * @description 保存上传的 PDF 到 data/knowledge/{subject}/（仅 .pdf）
 * @param subjectCode 科目 code
 * @param fileName 原始文件名（用于取扩展名与展示名）
 * @param buf 文件内容
 * @returns 成功返回 { filePath, size }；失败返回 Error 实例
 */
export async function saveKnowledgePdf(subjectCode: string, fileName: string, buf: Buffer): Promise<{ filePath: string; size: number } | Error> {
  if (!/\.pdf$/i.test(fileName)) return new Error('仅支持 PDF 文件')
  // 文件名只保留安全字符，避免路径穿越与奇怪字符
  const safeName = fileName.replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '')
  if (!safeName || safeName === '.pdf') return new Error('文件名非法')
  const filePath = `knowledge/${subjectCode}/${safeName}`
  const abs = resolveDataPath(filePath)
  if (abs instanceof Error) return abs
  try {
    await fsp.mkdir(abs.slice(0, abs.lastIndexOf(sep)), { recursive: true })
    await fsp.writeFile(abs, buf)
    return { filePath, size: buf.length }
  } catch {
    return new Error('PDF 写入失败')
  }
}

/**
 * @description 删除 PDF 文件（文件不存在视为已删除）
 * @param filePath knowledge_items.file_path
 */
export async function deleteKnowledgePdf(filePath: string): Promise<Error | null> {
  const abs = resolveDataPath(filePath)
  if (abs instanceof Error) return abs
  try {
    await fsp.unlink(abs)
    return null
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null
    return new Error('PDF 删除失败')
  }
}
