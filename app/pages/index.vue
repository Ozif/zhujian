<script setup lang="ts">
// @description 首页。两稿的结构差异很大，一份 DOM 适配不了，沿用页头的做法：两套 DOM 都渲染，CSS 按 768px 二选一显示
//              （.home-pc / .home-mobile，见 app.css「首页双形态」），两套的样式全部来自 design.css
// @see ../../quiz-v2-目录树.md；两套 DOM 分别平移自 PC 稿、移动稿的 page-home
usePageSeo({
  title: '竹简学习台 · 题库学习工具',
  description: '按科目在线答题、简答题背诵与知识点资料下载，题库覆盖发电厂电气部分、电力法律法规、线性代数等课程，支持导入本地题库离线练习。',
  path: '/',
  ogTitle: '竹简学习台 · 题库 · 背诵 · 知识点',
  // 首页标题里已经带了站点名，不套「· 竹简学习台」后缀
  bareTitle: true,
})

// 赞赏弹窗是共享状态（RewardModal 挂在 app.vue），页脚与两套 hero 里的入口打开的都是它
const rewardOpen = useState('reward-open', () => false)
// App 形态（编译期常量）：知识点与网页后台不进 App，入口换成「题库」（按科目管理本机题库、从服务器 / 本地文件 / 粘贴 JSON 导入）与「服务器」；
//   版本发布页也不进 App（用户 2026-12-30 定），原入口直接指向 GitHub 仓库（REPO_URL）；见 utils/site-links.ts
const isApp = __APP_BUILD__
// 「GitHub」入口指向的仓库地址（见 utils/site-links.ts）：App 里替代版本发布页；网页首页 hero 的第二个按钮
//   （2026-12-30 用户要求把网页的「进入后台」换成 GitHub，后台入口保留在「更多」、页头导航、页脚与底部导航里）
const repoUrl = REPO_URL
</script>

<template>
  <!-- PC：两屏满屏。第一屏全屏 hero（文案 + 题款 + 朱印），第二屏三大入口；页脚由 layout 在两屏之后给出。
       类名 snap / snap-screen 来自设计稿，当时靠 scroll-snap 翻页；吸附已在 app.css 末尾统一关掉，现在就是普通连续滚动 -->
  <section id="page-home" class="home-pc" aria-label="首页">
    <div class="snap">
      <section class="snap-screen snap-hero gf-scene" aria-label="竹简学习台">
        <div class="hero-bg" aria-hidden="true" />
        <div class="hero-veil" aria-hidden="true" />
        <div class="c-wrap c-split" data-ratio="wide">
          <div>
            <p class="c-micro">{{ isApp ? '题库 · 背诵' : '题库 · 背诵 · 知识点' }}</p>
            <h1 class="c-display" data-words aria-label="竹简学习台">竹简|学习台</h1>
            <p class="c-lead">把一套套题库，写成可以慢慢翻阅的竹简。</p>
            <HomeNotice />
            <button class="reward-link" type="button" @click="rewardOpen = true">喜欢的可以赞赏一下</button>
            <div class="c-row" style="margin-top:var(--gap)">
              <NuxtLink class="c-btn c-btn-primary" to="/hub?mode=quiz">开始答题</NuxtLink>
              <NuxtLink v-if="isApp" class="c-btn c-btn-line" to="/app/banks">题库管理</NuxtLink>
              <!-- 网页：第二个按钮指向 GitHub（新开页）。后台入口在下面「更多」的「管理后台」、页头导航、页脚与底部导航里 -->
              <a v-else class="c-btn c-btn-line" :href="repoUrl" target="_blank" rel="noopener">GitHub</a>
            </div>
          </div>
          <div class="hero-side">
            <div class="hero-poem" style="--poem-size:clamp(24px,4vw,36px)">
              <p>学而时习之</p><p>不亦<em>说</em>乎</p>
            </div>
            <span class="gf-seal-svg" data-seal="竹简" style="--size:44px" role="img" aria-label="竹简朱印" />
          </div>
        </div>
      </section>

      <section class="snap-screen c-band-1" aria-label="三大入口">
        <div class="c-wrap">
          <div class="gf-chapter">
            <span class="gf-seal" data-kind="zhu" style="--size:40px">壹</span>
            <h2 class="c-h1">三大入口</h2>
            <p class="c-muted">{{ isApp ? '答题 · 背诵 · 题库，一屏一事。' : '答题 · 背诵 · 知识点，一屏一事。' }}</p>
          </div>
          <div class="c-grid-3 c-reveal">
            <NuxtLink class="c-card entry-card" to="/hub?mode=quiz">
              <svg class="c-icon" aria-hidden="true"><use href="#i-book" /></svg>
              <h3 class="c-h3">答题</h3>
              <p class="c-body c-muted">逐卷练习，即时对答案、看解析。</p>
            </NuxtLink>
            <NuxtLink class="c-card entry-card" to="/hub?mode=recite">
              <svg class="c-icon" aria-hidden="true"><use href="#i-edit" /></svg>
              <h3 class="c-h3">背诵</h3>
              <p class="c-body c-muted">遮住答案默背，按记忆曲线复习。</p>
            </NuxtLink>
            <NuxtLink v-if="isApp" class="c-card entry-card" to="/app/banks">
              <svg class="c-icon" aria-hidden="true"><use href="#i-upload" /></svg>
              <h3 class="c-h3">题库</h3>
              <p class="c-body c-muted">按科目管理本机题库，可从服务器、本地文件或粘贴的 JSON 导入。</p>
            </NuxtLink>
            <NuxtLink v-else class="c-card entry-card" to="/hub?mode=knowledge">
              <svg class="c-icon" aria-hidden="true"><use href="#i-mountain" /></svg>
              <h3 class="c-h3">知识点</h3>
              <p class="c-body c-muted">按章节梳理考点，错题自动归档。</p>
            </NuxtLink>
          </div>
          <div class="more-block" style="margin-top:48px">
            <p class="c-micro c-muted">更多</p>
            <div class="c-row">
              <NuxtLink v-if="isApp" class="c-btn c-btn-line" to="/app/servers">
                <svg class="c-icon" aria-hidden="true"><use href="#i-code" /></svg>服务器管理
              </NuxtLink>
              <NuxtLink v-else class="c-btn c-btn-line" to="/admin" rel="nofollow">
                <svg class="c-icon" aria-hidden="true"><use href="#i-code" /></svg>管理后台
              </NuxtLink>
              <!-- App 里没有版本发布页（之后仓库要开源）：这个入口直接指向 GitHub，由启动插件交给系统浏览器打开 -->
              <a v-if="isApp" class="c-btn c-btn-line" :href="repoUrl" target="_blank" rel="noopener">
                <svg class="c-icon" aria-hidden="true"><use href="#i-globe" /></svg>GitHub
              </a>
              <NuxtLink v-else class="c-btn c-btn-line" to="/release">
                <svg class="c-icon" aria-hidden="true"><use href="#i-download" /></svg>版本发布
              </NuxtLink>
            </div>
          </div>
          <div class="gf-brush-rule gf-draw" style="--len:36%" aria-hidden="true" />
        </div>
      </section>
    </div>
  </section>

  <!-- 移动：圆角卡 hero（题款、朱印落在卡片右上）+ 纵向入口，普通滚动，不做满屏吸附 -->
  <section class="home-mobile c-section c-section-compact" aria-label="首页">
    <div class="c-wrap">
      <div class="hero gf-scene" aria-label="竹简学习台">
        <div class="hero-bg" aria-hidden="true" />
        <div class="hero-veil" aria-hidden="true" />
        <div class="hero-in">
          <p class="c-micro">{{ isApp ? '题库 · 背诵' : '题库 · 背诵 · 知识点' }}</p>
          <h1 class="c-display" data-words aria-label="竹简学习台">竹简|学习台</h1>
          <p class="c-body c-muted">把一套套题库，写成可以慢慢翻阅的竹简。</p>
          <HomeNotice />
          <button class="reward-link" type="button" @click="rewardOpen = true">喜欢的可以赞赏一下</button>
          <div class="c-row" style="--gap:10px">
            <NuxtLink class="c-btn c-btn-primary" to="/hub?mode=quiz" style="flex:1;min-height:44px">开始答题</NuxtLink>
          </div>
          <div class="hero-poem"><p>学而时习之</p><p>不亦<em>说</em>乎</p></div>
          <span class="gf-seal-svg hero-seal" data-seal="竹简" style="--size:40px" role="img" aria-label="竹简朱印" />
        </div>
      </div>

      <div class="gf-chapter" style="margin-top:40px">
        <span class="gf-seal" data-kind="zhu" style="--size:40px">壹</span>
        <h2 class="c-h1">三大入口</h2>
        <p class="c-muted">{{ isApp ? '答题 · 背诵 · 题库，一屏一事。' : '答题 · 背诵 · 知识点，一屏一事。' }}</p>
      </div>
      <div class="c-stack c-reveal" style="--gap:12px;margin-top:16px">
        <NuxtLink class="c-card entry-card" to="/hub?mode=quiz">
          <svg class="c-icon" aria-hidden="true"><use href="#i-book" /></svg>
          <h3 class="c-h3">答题</h3>
          <p class="c-body c-muted">逐卷练习，即时对答案、看解析。</p>
        </NuxtLink>
        <NuxtLink class="c-card entry-card" to="/hub?mode=recite">
          <svg class="c-icon" aria-hidden="true"><use href="#i-edit" /></svg>
          <h3 class="c-h3">背诵</h3>
          <p class="c-body c-muted">遮住答案默背，按记忆曲线复习。</p>
        </NuxtLink>
        <NuxtLink v-if="isApp" class="c-card entry-card" to="/app/banks">
          <svg class="c-icon" aria-hidden="true"><use href="#i-upload" /></svg>
          <h3 class="c-h3">题库</h3>
          <p class="c-body c-muted">按科目管理本机题库，可从服务器、本地文件或粘贴的 JSON 导入。</p>
        </NuxtLink>
        <NuxtLink v-else class="c-card entry-card" to="/hub?mode=knowledge">
          <svg class="c-icon" aria-hidden="true"><use href="#i-mountain" /></svg>
          <h3 class="c-h3">知识点</h3>
          <p class="c-body c-muted">按章节梳理考点，错题自动归档。</p>
        </NuxtLink>
      </div>
      <div class="more-block">
        <p class="c-micro c-muted">更多</p>
        <div class="c-row" style="--gap:10px">
          <NuxtLink v-if="isApp" class="c-btn c-btn-line" to="/app/servers" style="flex:1;min-height:44px">
            <svg class="c-icon" aria-hidden="true"><use href="#i-code" /></svg>服务器管理
          </NuxtLink>
          <NuxtLink v-else class="c-btn c-btn-line" to="/admin" rel="nofollow" style="flex:1;min-height:44px">
            <svg class="c-icon" aria-hidden="true"><use href="#i-code" /></svg>管理后台
          </NuxtLink>
          <a v-if="isApp" class="c-btn c-btn-line" :href="repoUrl" target="_blank" rel="noopener" style="flex:1;min-height:44px">
            <svg class="c-icon" aria-hidden="true"><use href="#i-globe" /></svg>GitHub
          </a>
          <NuxtLink v-else class="c-btn c-btn-line" to="/release" style="flex:1;min-height:44px">
            <svg class="c-icon" aria-hidden="true"><use href="#i-download" /></svg>版本发布
          </NuxtLink>
        </div>
      </div>
      <div class="gf-brush-rule gf-draw" style="--len:36%" aria-hidden="true" />
    </div>
  </section>
</template>
