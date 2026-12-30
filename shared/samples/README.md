# shared/samples/ — 题库格式示例

> 两份示例题库，给「查看示例格式」用的：App 的导入题库弹窗（`app/pages/app/banks.vue` → `app/components/app/ImportBanksModal.vue`）和网页的本地题库弹窗（`app/components/LocalBankModal.vue`）都从这里读，用普通的 `import x from '…/bank-quiz.json'` 导入后 `JSON.stringify(x, null, 2)` 成文本显示与复制。
> **不要用 Vite 的 `?raw`**：它在 Nitro 的服务端打包里不被识别，`npm run build` 会报 `Could not load …bank-recite.json?raw`（2026-12-30 踩过）。

| 文件 | 给谁看 | 内容 |
|---|---|---|
| `bank-quiz.json` | 答题题库 | 旧站的「示例题库」：4 道题，单选 / 多选 / 填空（`gap`，多空）/ 简答（`short`）各一道，覆盖选项、多空答案、LaTeX 公式（`$…$`）、图片路径（`titleImg`）、代码块（`answerCode`） |
| `bank-recite.json` | 背诵题库 | 旧站的「示例题库（背诵）」：3 道 `short` 题，答案分段用 `\n` |

两份都带 `llm_prompt`：写给 AI 看的整理要求。管理员把整个文件丢给 AI、让它按这个格式整理题目时，这段会一起带过去（用户 2026-12-30 要求直接沿用旧站的示例题库）。

## 约定

- 两份文件都**必须能通过** `../utils/bank-validate.ts` 的校验（改了示例后跑一遍导入确认）：管理员照着示例填出来的题库，App 与网页都要能直接导入。
- 示例里的图片路径（`img/55.png` 之类）只是演示写法，图片文件并不存在；不要为了示例把图片拷进来。
- 文件名前缀 `bank-` 与题库 JSON 的命名习惯一致；改文件名要同步改两个弹窗里的 `import`。
