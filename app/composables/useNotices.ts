// @description 公告数据：网站走 GET /api/notices（服务端取好随首屏直出）；App（__APP_BUILD__）聚合「用户添加的所有服务器」的公告，每条带来源
// @see ../components/home/HomeNotice.vue（展示）、./useAppServers.ts（App 的跨域请求）、../server/api/notices.get.ts
// 2026-12-30 用户定：App 的首页公告 = 所有服务器的公告合在一起。

export interface NoticeItem {
  /** App 里是「服务器id:公告id」（不同服务器的公告 id 可能重复）；网站里就是公告 id */
  id: string
  content: string
  /** 来源服务器名（仅 App；网站里没有） */
  source?: string
}

export interface NoticeSource {
  notices: Ref<NoticeItem[]>
  pending: Ref<boolean>
  /** 重新拉取 */
  reload: () => Promise<void>
}

// ---------------- App：聚合所有服务器的公告 ----------------

const appNotices = ref<NoticeItem[]>([])
const appPending = ref(true)
/** 正在进行的那次请求（只用来合并并发，完成后必须清空，否则之后再也不重拉） */
let appLoading: Promise<void> | null = null

async function loadAppNotices(): Promise<void> {
  if (appLoading) return appLoading
  const run = (async () => {
    const { servers } = useAppServers()
    // 每台服务器各拉各的；某一台连不上不影响其它（它的公告这次就不出现）
    const results = await Promise.all(servers.value.map(async (server) => {
      const list = await appFetch<Array<{ id: string; content: string }>>(server, '/api/notices')
      if (list instanceof Error || !Array.isArray(list)) return []
      return list.map(n => ({ id: `${server.id}:${n.id}`, content: n.content, source: server.name }))
    }))
    appNotices.value = results.flat()
    appPending.value = false
  })()
  appLoading = run
  try {
    await run
  } finally {
    appLoading = null
  }
}

function useAppNotices(): NoticeSource {
  // 进首页拉一次；服务器增减之后（比如刚添加第一台）再拉一次
  onMounted(() => { loadAppNotices() })
  watch(() => useAppServers().servers.value.length, () => { loadAppNotices() })
  return { notices: appNotices, pending: appPending, reload: loadAppNotices }
}

// ---------------- 网站：服务端取好 ----------------

async function useWebNotices(): Promise<NoticeSource> {
  const { data, pending, refresh } = await useFetch<NoticeItem[]>('/api/notices', { key: 'notices' })
  return {
    notices: computed(() => data.value ?? []),
    pending,
    reload: async () => { await refresh() },
  }
}

/**
 * @description 公告数据源（组件 setup 里 await 调用）
 */
export function useNotices(): Promise<NoticeSource> {
  if (__APP_BUILD__) return Promise.resolve(useAppNotices())
  return useWebNotices()
}
