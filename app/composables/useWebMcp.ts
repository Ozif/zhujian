// @description WebMCP 注册（基于 @vueuse/core 的 useWebMCP，与旧站同一机制）：把 shared/utils/webmcp-tools.ts 里的工具注册到 document.modelContext
// 挂载与卸载策略（对应官方文档的建议：不要为「当前页面、当前身份下用户做不了的操作」注册工具）：
//   ① 公开的只读工具：全站每个页面都挂——在 app.vue 的 setup 里同步调 useWebMcpTools()。
//      Nuxt 是单页应用，路由切换不会卸载根组件，所以整站只需注册一次；关掉页面后文档销毁，工具随之消失
//   ② 管理类工具：只在后台页挂——在 pages/admin/index.vue 的 setup 里同步调 useAdminWebMcpTools(me, isSuper)。
//      登录后才注册（后台页有登录守卫，未登录根本渲染不出来；me 为空时也不注册）；仅超管可用的工具按角色开关；
//      退出登录（me 清空）或离开后台（页面组件卸载）时自动注销
// 卸载不手写：每个工具各调一次 useWebMCP，它随所在组件的作用域销毁自动注销；enabled 变 false 也会先注销
// 两个注意点：
//   - 必须在 setup 顶层同步调用。useWebMCP 靠「当前作用域」登记清理函数，放进 onMounted 里会拿不到作用域，卸载时就不注销了
//   - 浏览器不支持 WebMCP（document.modelContext 不存在）时 useWebMCP 自动空转；服务端渲染阶段同样空转
// @see ../../quiz-v2-目录树.md；说明书 public/.well-known/webmcp.md
import { useWebMCP } from '@vueuse/core'
import type { Ref } from 'vue'
import { WEBMCP_ADMIN_TOOLS, WEBMCP_PUBLIC_TOOLS } from '../../shared/utils/webmcp-tools'

/**
 * @description 注册全站公开的只读工具（list_subjects / list_banks / get_bank / validate_bank / list_knowledge / list_releases）
 * @returns 无
 */
export function useWebMcpTools(): void {
  for (const tool of WEBMCP_PUBLIC_TOOLS) {
    useWebMCP({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      execute: args => tool.execute(args),
    })
  }
}

/**
 * @description 注册后台页的管理类工具。未登录不注册；仅超管可用的工具（auth 为 super）只有超级管理员才注册
 * @param me 当前登录的管理员（useAdmin().me），未登录为 null
 * @param isSuper 当前登录者是否超级管理员（useAdmin().isSuper）
 * @returns 无
 */
export function useAdminWebMcpTools(me: Ref<unknown>, isSuper: Ref<boolean>): void {
  for (const tool of WEBMCP_ADMIN_TOOLS) {
    useWebMCP({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      // 用 != null 同时排除 null 与 undefined（me 未登录时两种值都可能出现）
      enabled: () => me.value != null && (tool.auth === 'super' ? isSuper.value : true),
      execute: args => tool.execute(args),
    })
  }
}
