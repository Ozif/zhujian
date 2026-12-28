// @description 生成 WebMCP 机器可读清单（GET /.well-known/webmcp 与 /.well-known/webmcp.json 的内容）
// 清单来自 shared/utils/webmcp-tools.ts——浏览器端注册的工具就是那一份定义，所以清单不会和实际注册的工具脱节
// 清单里把两种调用方式都写清楚：① 在浏览器页面里走 document.modelContext（WebMCP 本体）；② 带 AI 密钥直接调 HTTP 接口
// @see ../../quiz-v2-目录树.md
import { listWebMcpToolMeta } from '../../shared/utils/webmcp-tools'

/**
 * @description 组装 WebMCP 机器可读清单
 * @param origin 站点源（协议 + 主机 + 端口），取自当前请求，用来拼出接口的完整地址
 * @returns 可直接 JSON 序列化的清单对象
 */
export function buildWebMcpManifest(origin: string): Record<string, unknown> {
  // 每个工具的接口地址补上站点源，path 里的 {x} 仍是路径参数占位符
  const tools = listWebMcpToolMeta().map(t => ({ ...t, http: { ...t.http, url: origin + t.http.path } }))
  return {
    version: 1,
    name: '竹简学习台',
    description: '题库学习站点的结构化能力清单：科目、题库、知识点、版本发布与后台管理。供浏览器内的 AI 代理（WebMCP）或持 AI 密钥的 HTTP 客户端使用。',
    guide: `${origin}/.well-known/webmcp.md`,
    protocol: {
      javascript: {
        api: 'document.modelContext',
        requires: '支持 WebMCP 的浏览器（Chrome / Edge 的受支持版本），页面需运行在 HTTPS 或 localhost 下',
        discover: 'await document.modelContext.getTools()',
        execute: 'await document.modelContext.executeTool(tool, args)   // tool 必须是 getTools() 返回数组里的那个对象本身，不能传工具名',
        changeEvent: "document.modelContext.addEventListener('toolchange', …)",
        auth: '工具在页面里执行，沿用浏览器中管理员的登录会话（cookie）。未登录时只有 auth 为 public 的工具',
        mountedOn: {
          public: '全站每个页面',
          admin: '仅后台页面 /admin，且已登录',
          super: '仅后台页面 /admin，且以超级管理员登录',
        },
        result: 'content[0].text 恒为 JSON 字符串：成功 { ok: true, data }；失败 { ok: false, error: { code, message } } 且 isError 为 true',
      },
      http: {
        baseUrl: origin,
        auth: {
          type: 'bearer',
          header: 'Authorization: Bearer <AI 密钥>',
          where: '后台「密钥」页签生成，明文只在生成时显示一次',
          scopes: {
            'webmcp:read': '只能调用 method 为 GET 的接口',
            'webmcp:rw': '可调用全部接口',
          },
          note: '以密钥创建者的身份生效；auth 为 super 的接口要求创建者是超级管理员。生成 / 删除密钥与管理员账号只能用浏览器登录会话',
        },
      },
    },
    tools,
  }
}
