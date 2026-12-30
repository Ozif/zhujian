<script setup lang="ts">
// @description 页脚：品牌 + 导航 + 关于 + 落款印章（全站各页共用，首页也有：PC 稿里首页两屏吸附之后自然露出）
// @see ../../../quiz-v2-目录树.md；DOM 平移自移动稿 footer.c-footer；宽屏多列 / 窄屏单列的切换在 app.css
// 「关于」栏（2026-12-28 用户要求把说明文字换成入口）：WebMCP 支持 → 说明书（App 里没有，不显示）；学生项目 → 地址待定先用 # 占位；
// 赞赏 → 打开共享的赞赏弹窗（RewardModal，挂在 app.vue，首页 hero 里也有一个入口）
// 导航项见 utils/app-nav.ts（网站与 App 各一套；App 的「GitHub」是外部地址，下面按外链新开页渲染）
// 模板里不能直接写构建期常量 __APP_BUILD__（会被编译成 _ctx.__APP_BUILD__ 取不到值），要先接成 isApp
const isApp = __APP_BUILD__
const rewardOpen = useState('reward-open', () => false)
const footerItems = getNav().footerItems
</script>

<template>
  <footer class="c-footer">
    <div class="c-wrap">
      <div class="c-footer-grid">
        <div>
          <NuxtLink to="/" class="c-brand">竹简学习台</NuxtLink>
          <p class="c-body c-muted">本地题库 · 离线练习 · 不上传任何数据。</p>
        </div>
        <div>
          <h4 class="c-footer-h">导航</h4>
          <ul class="c-footer-list">
            <li v-for="it in footerItems" :key="it.to">
              <!-- 外部地址（App 的 GitHub 入口）：新开页打开；App 里由启动插件接管，交给系统浏览器 -->
              <a v-if="it.to.startsWith('http')" :href="it.to" target="_blank" rel="noopener">{{ it.label }}</a>
              <NuxtLink v-else :to="it.to" :rel="it.to === '/admin' ? 'nofollow' : undefined">{{ it.label }}</NuxtLink>
            </li>
          </ul>
        </div>
        <div>
          <h4 class="c-footer-h">关于</h4>
          <ul class="c-footer-list">
            <!-- WebMCP 是给 AI 助手访问网站用的，App 里没有这个页面 -->
            <li v-if="!isApp"><a href="/.well-known/webmcp.md" target="_blank" rel="noopener">WebMCP 支持</a></li>
            <!-- 学生项目的地址还没定，先用 # 占位（点了不跳转）；地址定下来后把 href 换掉即可 -->
            <li><a href="#" @click.prevent>学生项目</a></li>
            <li><button class="reward-link" type="button" @click="rewardOpen = true">喜欢的可以赞赏一下</button></li>
          </ul>
        </div>
      </div>
      <div class="c-footer-base">
        <span class="gf-colophon">丙午年冬 · 录于竹简学习台</span>
        <span class="gf-seal-svg" data-seal="竹简学习台" style="--size:52px" role="img" aria-label="竹简学习台印章" />
      </div>
    </div>
  </footer>
</template>
