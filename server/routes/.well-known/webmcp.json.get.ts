// @description WebMCP 机器可读清单：GET /.well-known/webmcp.json（返回 JSON，与 /.well-known/webmcp 内容完全相同，多一个带扩展名的地址方便识别）
// @see ../../../quiz-v2-目录树.md；内容来自 server/utils/webmcp-manifest.ts，与浏览器端注册的工具是同一份定义
export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'public, max-age=300')
  return buildWebMcpManifest(getRequestURL(event).origin)
})
