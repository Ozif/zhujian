# public/ — 静态资源

> Nuxt 会把这个目录下的文件**原样发布**到网站根路径：`public/img/a.jpg` → `/img/a.jpg`。所以这里只放可以公开的东西。唯一的例外是本说明文件：它已在 `nuxt.config.ts` 里用 `nitro.ignore: ['**/README.md']` 排除出构建产物，不会被发布。总览见根目录 [`MAP.md`](../MAP.md)。

| 文件 | 网址 | 用途 |
|---|---|---|
| `guofeng.js` | `/guofeng.js` | 设计稿附带的动效运行时（国风层）。**原样平移，勿改** |
| `img/icons.svg` | `/img/icons.svg` | 设计稿的图标源文件。站点实际使用的是由它生成的 `app/components/global/IconSprite.vue`（由 `scripts/gen-design-css.mjs` 生成），这个文件留作源文件备份 |
| `img/photo-1570480046595-d53806a65255.jpg` | `/img/photo-1570480046595-d53806a65255.jpg` | PC 页面左右两侧的装裱竹条背景（`.bamboo-strip`） |
| `img/photo-1577199019410-0d4567e04117.jpg` | `/img/photo-1577199019410-0d4567e04117.jpg` | 首页首屏背景（`.hero-bg`） |
| `img/photo-1558299244-f4bb4dd735b2.jpg` | `/img/photo-1558299244-f4bb4dd735b2.jpg` | 发布页顶部横幅背景（`.pub-banner-bg`） |
| `img/zs1.png` | `/img/zs1.png` | 赞赏码（1037×1037，自旧站 `public/zs1.png` 平移）。首页 hero 与页脚的「喜欢的可以赞赏一下」弹窗里展示 |
| `.well-known/webmcp.md` | `/.well-known/webmcp.md` | **WebMCP 使用指南**（面向 AI 代理的 Markdown 说明书），原样发布。页脚「WebMCP 支持」链接的就是它 |
| `favicon.svg` | `/favicon.svg` | 网站图标（现代浏览器）：朱红圆角方块 + 宣纸色「竹」，与页头品牌印章同一套颜色（`#c23a2b` / `#f3ecdd`）。手写的 SVG，要改样式直接改它 |
| `favicon-96.png` | `/favicon-96.png` | 网站图标 96×96（不支持 SVG 图标的浏览器；也是 Google 搜索结果里显示的那一档尺寸） |
| `favicon.ico` | `/favicon.ico` | 网站图标 48×48 的 ico 封装（老浏览器兜底；不写它浏览器也会去请求这个地址） |
| `apple-touch-icon.png` | `/apple-touch-icon.png` | 180×180，iOS 加书签用。直角、不带透明（系统自己加圆角） |
| `og-image.jpg` | `/og-image.jpg` | 分享卡片图 1200×630：微信 / QQ / Twitter / Telegram 等分享链接时显示的大图，由 `usePageSeo()` 写进每页的 `og:image` |

图标与分享图的声明在 `nuxt.config.ts` 的 `app.head.link` 与 `app/composables/usePageSeo.ts`；尺寸是否正确由 `npm run check:seo` 核对。

三张照片的来源是 Unsplash License；原页脚「关于」栏里的来源标注已按用户要求移除（2026-12-28），来源信息记在这里。

---

## 图标与分享图是怎么生成的

都是二进制图片，项目里没有装图像库，所以用**内置浏览器截图**生成（2026-12-28）：

- **图标**：写一个临时 HTML，把 SVG 图标按 48 / 96 / 180 像素摆在固定坐标上，用内置浏览器截图并按坐标裁出精确尺寸的 PNG；`favicon.ico` 是把 48×48 的 PNG 包进 ico 容器（ico 允许直接内嵌 PNG，6 字节文件头 + 16 字节目录项 + PNG 数据）。字体用的是系统的楷体（与页头印章同一字体栈）。
- **分享图**：一个 1200×630 的临时 HTML（印章 + 「竹简学习台」+ 标语 + 四个科目 + 右侧装裱竹条照片），内置浏览器视口设成 1200×630 截图得到 PNG（约 750 KB），再在页面里用 `<canvas>` 重新编码成 JPEG（质量 0.88，约 140 KB）。

要换设计：改 `favicon.svg` 的样式后重新截一遍 PNG / ico；分享图重做一张 1200×630 的 JPG 覆盖 `og-image.jpg` 即可（文件名别改，各页面的 `og:image` 都指向它）。截图用的源页面与 ico 封装脚本留在 [`scripts/brand/`](../scripts/README.md)，做法见那里。

---

## `.well-known/webmcp.md` — WebMCP 说明书

本站把能力整理成 19 个结构化工具供 AI 代理调用（工具定义在项目根目录 `shared/utils/webmcp-tools.ts`）。代理有三种方式了解这些工具：

| 地址 | 内容 | 来源 |
|---|---|---|
| `/.well-known/webmcp.md` | **这份静态 Markdown 指南**：挂载规则、两种调用方式、返回值约定、工具一览、逐工具参数表、题库 JSON 结构、端到端示例、行为守则 | 本文件，手写 |
| `/.well-known/webmcp` | 机器可读清单（JSON）：每个工具的 `inputSchema`、行为注解、所需身份、接口完整地址 | 服务端从 `shared/` 的定义实时生成（`server/utils/webmcp-manifest.ts`） |
| `/.well-known/webmcp.json` | 与上一项完全相同 | 同上 |

**改工具时怎么办**：改 `shared/utils/webmcp-tools.ts` 里的定义；清单会自动跟着变，**本文件要手动同步**（工具一览表、参数表、示例）。跑 `npm run check:webmcp` 会核对本文件里的工具名与定义是否一致（见 [../scripts/README.md](../scripts/README.md)）。

**写这份说明书的约定**：不硬编码域名（用「本站」或占位符，完整地址由 JSON 清单按请求的站点源拼出）；每个工具都要在「工具一览」与「逐工具参数」里出现；写清楚哪些操作会删数据、哪些只读。

---

## guofeng.js 做了什么

一个无依赖的小脚本，加载后导出 `window.Guofeng = { init, observe, replay, applyTexture }`：

| 函数 | 作用 |
|---|---|
| `init()` | = 下面三件 + 监听 `<html>` 的主题属性变化后重做纹理 |
| `site()` | 页面级行为：点击 `[data-c-mode-toggle]` 翻转 `<html data-mode>` 并把偏好存进 `localStorage('c-mode')`；导航滚动发丝线；输入法回车不提交表单；打印时强制亮色 |
| `applyTexture()` | 按主题变量 `--gf-texture-kind` 生成宣纸 / 绢 / 壁画的纸纹背景 |
| `observe(root)` | 给进入视口的元素加 `.is-in` 触发入场动效；顺带把 `[data-words]` 标题切成词、`.gf-poem` 切成字、画 `[data-gf-mountains]` 的远山。**只查找 root 的后代，不含 root 自身**——所以要对某个带入场类的容器补观察时，传它的父级或 `document`，不能传它自己 |

入场动效监听的元素（脚本里的 `REVEAL` 常量）：`.c-reveal`、`.c-rule`、`[data-words]`、`.gf-poem`、`.gf-ink-in`、`.gf-stamp`、`.gf-handscroll`、`.gf-brush-rule.gf-draw`、`.gf-ink-spread`、`.gf-swing`、`.gf-ribbon`、`[data-reveal]`。**元素带上这些类之一才有入场动效**；没带 `is-in` 之前是隐藏态（只在 `<html class="js">` 时生效，所以禁用 JS 也能看到完整内容）。

### 它在项目里是怎么被加载的（重要）

**不是**在 `nuxt.config.ts` 里用 `<script src>` 直接引入，而是由 `app/composables/useGuofeng.ts` 在页面水合完成之后（`onNuxtReady`）动态创建 `<script>` 加载。原因：它会直接改 DOM，如果早于 Vue 水合执行，会产生 hydration mismatch。

它**不做**的事（容易误以为它做了）：

- 刷新后恢复明暗模式——它只在「系统主题变化且用户从未手动选过」时读 `c-mode`。刷新恢复靠 `nuxt.config.ts` 里的首帧内联脚本。
- 生成朱印 SVG——印章由 `useGuofeng.ts` 里的 `buildSeals()` 负责（从设计稿首页脚本平移过来的）。

## 换背景图

直接替换 `img/` 下的同名文件即可（样式里按文件名引用）。要改文件名的话，同步改 `design.css` 里的 `url("/img/…")`——但 `design.css` 是生成物，稳妥做法是先改设计稿再重新生成，或在 `app.css` 里覆盖。
