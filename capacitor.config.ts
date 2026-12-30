// @description Capacitor 配置：App 形态的打包参数
// @see ./nuxt.config.ts（网站 / App 两种构建共用的一份配置，靠 BUILD_TARGET=app 区分）、README.md（App 形态说明）
// appId 用域名倒置（ozif.codes → codes.ozif.quiz），作为 Android 包名，安装后不可改
// webDir 指向 App 构建产物：npm run build:app → .output/public
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'codes.ozif.quiz',
  appName: '竹简学习台',
  webDir: '.output/public',
  // WebView 里本地资源统一走 https://localhost（Capacitor 的默认值，这里显式声明）：
  // 页面内的相对请求（/favicon.svg 等）打到 Capacitor 内置服务器；
  // 跨服务器的题库 / 公告请求由 composables/useAppServers.ts 拼出完整 URL，走 CORS + App 密钥
  server: {
    androidScheme: 'https',
  },
}

export default config
