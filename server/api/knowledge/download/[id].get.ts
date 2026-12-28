// @description PDF 下载（流式响应）；无在线查看端点
// @see ../quiz-v2-目录树.md；用户定稿：知识点只下载不显示
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  const item = getKnowledgeMeta(id)
  if (!item || item.kind !== 'pdf' || !item.file_path) throw createError({ statusCode: 404, statusMessage: '文件不存在' })

  const abs = resolveDataPath(item.file_path)
  if (abs instanceof Error) throw createError({ statusCode: 400, statusMessage: abs.message })

  const buf = await readFile(abs)
  setHeader(event, 'Content-Type', 'application/pdf')
  setHeader(event, 'Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(item.title)}`)
  return buf
})
