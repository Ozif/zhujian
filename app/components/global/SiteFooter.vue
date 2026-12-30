<script setup lang="ts">
// @description 页脚：品牌 + 导航 + 关于 + 落款印章（全站各页共用，首页也有：PC 稿里首页两屏吸附之后自然露出）
// @see ../../../quiz-v2-目录树.md；DOM 平移自移动稿 footer.c-footer；宽屏多列 / 窄屏单列的切换在 app.css
// 「关于」栏（2026-12-28 用户要求把说明文字换成入口）：WebMCP 支持 → 说明书；学生项目 → 地址待定先用 # 占位；
// 赞赏 → 打开共享的赞赏弹窗（RewardModal，挂在 app.vue，首页 hero 里也有一个入口）
const rewardOpen = useState('reward-open', () => false)
// 「GitHub」入口指向的仓库地址（见 utils/site-links.ts）
const repoUrl = REPO_URL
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
            <li><NuxtLink to="/hub">学习</NuxtLink></li>
            <li><NuxtLink to="/admin" rel="nofollow">后台</NuxtLink></li>
            <li><NuxtLink to="/release">发布</NuxtLink></li>
            <!-- GitHub 是外部地址（2026-12-30 用户要求加的，地址见 utils/site-links.ts）：新开页打开 -->
            <li><a :href="repoUrl" target="_blank" rel="noopener">GitHub</a></li>
          </ul>
        </div>
        <div>
          <h4 class="c-footer-h">关于</h4>
          <ul class="c-footer-list">
            <li><a href="/.well-known/webmcp.md" target="_blank" rel="noopener">WebMCP 支持</a></li>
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
