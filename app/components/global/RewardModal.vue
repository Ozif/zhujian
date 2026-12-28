<script setup lang="ts">
// @description 赞赏弹窗（全站只挂一个，在 app.vue 里，与 UiToast 并排）：页脚与首页 hero 的「喜欢的可以赞赏一下」打开的都是它
// 平移自旧站的赞赏弹窗：感谢支持 + 赞赏码 zs1.png。开关是共享状态（useState），任何地方写入都会打开
// @see ../../../quiz-v2-目录树.md
const open = useState('reward-open', () => false)
</script>

<template>
  <UiModal v-model:open="open" title="感谢支持" width="360px">
    <p class="c-body">本平台由同学自费提供，喜欢的可以赞赏一下～</p>
    <img class="reward-img" src="/img/zs1.png" alt="赞赏码" width="1037" height="1037">
  </UiModal>
</template>
