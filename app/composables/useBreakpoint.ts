// @description 全局断点：isMobile(≤768px) 是组件双形态切换的唯一依据（PC 侧栏 ↔ 移动弹窗 / TabBar）
// @see ../../quiz-v2-目录树.md「组件双形态」
// 断点必须与 CSS 一致：design.css 末尾的移动端覆盖块是 @media (max-width:768px)，app.css 里的双形态切换
// （页头 / 首页 / 面包屑 / 章节标题）也是 768px。两边不一致时，中间那段宽度会出现「CSS 已是手机布局、JS 却还渲染 PC 侧栏」
// SSR 安全：服务端渲染时一律视为 PC，客户端挂载后再按真实宽度修正，避免 hydration 不匹配。
// 代价是手机的首帧会先输出 PC 形态再被替换，所以 PC 专属的侧栏在 app.css 里用 CSS 先隐藏了一层
export function useBreakpoint() {
  const isMobile = useState<boolean>('bp-mobile', () => false)
  const isReady = useState<boolean>('bp-ready', () => false)

  onMounted(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const apply = () => { isMobile.value = mq.matches }
    apply()
    isReady.value = true
    mq.addEventListener('change', apply)
    onUnmounted(() => mq.removeEventListener('change', apply))
  })

  return { isMobile, isReady }
}
