// @description 构建期常量的类型声明：nuxt.config.ts 的 vite.define 在 App 构建时把 __APP_BUILD__ 编译成 true，网站构建编译成 false
// @see ../../../nuxt.config.ts（vite.define）、app/composables/useBanks.ts（按它切换数据源的例子）
// 用法：`if (__APP_BUILD__) { … App 形态 … } else { … 网站形态 … }`，死分支会被整段消除。
// 不要写成运行时判断（如读 runtimeConfig）：那样两套代码都会进产物
declare const __APP_BUILD__: boolean
