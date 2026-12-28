# app/layouts/ — 布局

> 页面的外壳：页头、页脚、导航这些每页都一样的东西写在这里，页面（`pages/`）只写内容区，通过 `<slot />` 填进来。上层文档见 [`../README.md`](../README.md)。

| 文件 | 谁用 | 结构 |
|---|---|---|
| `default.vue` | 所有学生侧页面（不写 `layout` 时的默认值），以及后台登录页 | `SiteHeader` → `<main id="main">`（内容）→ `SiteFooter` → `TabBar` |
| `admin.vue` | `pages/admin/index.vue`（`definePageMeta({ layout: 'admin' })`） | `SiteHeader` → 面包屑「首页 › 管理后台」→ `AdminShell`（侧栏 / 顶部页签，内容在它的 `<slot />` 里）。**没有页脚和底部导航** |

## 两个布局共同的地方

- 外层都是 `<div class="site">` + `<main id="main" class="site-main">`：`.site` 是 `min-height: 100dvh` 的纵向弹性容器，`.site-main` 占满剩余高度，页脚始终贴底（`app.css`「布局骨架」）。
- 页头 `SiteHeader` 是双形态组件：PC 与移动两套 DOM 同时渲染，由 CSS 按 768px 二选一，布局里不用管。
- 「跳到正文」链接指向 `#main`（在 `SiteHeader.vue` 里），所以 `<main id="main">` 这个 id 不能改。

## `admin.vue` 的页签状态

当前页签存在网址的 `?tab=` 里（默认 `bank`）。`AdminShell` 抛出 `change(tab)` → 布局用 `router.replace` 改查询参数 → `pages/admin/index.vue` 按 `?tab=` 渲染对应页签组件。刷新、分享链接都能回到同一个页签。

登录守卫不在布局里，在 `pages/admin/index.vue` 的 `definePageMeta({ middleware: 'admin-auth' })`——布局在中间件放行之后才会渲染。
