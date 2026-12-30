# data/ — 运行时数据

> 这里放的是**站点运行时要读写的全部数据**。最重要的原则：**文件是唯一真源，`index.db` 只是列表索引**——索引丢了可以重建，文件丢了题就没了。

目录总览见根目录 [`MAP.md`](../MAP.md)，文件一行式职责见 [`../../quiz-v2-目录树.md`](../../quiz-v2-目录树.md)。

## 目录结构

```text
data/
├─ index.db              SQLite 索引库（含 -wal / -shm 两个伴随文件，运行时正常现象）
├─ .auth-secret          管理员会话的签名密钥（首次启动自动生成）
├─ quiz/                 答题题库 JSON，平铺存放
│  └─ img/               题目配图（题库里 titleImg 等字段引用的图片，按需存在）
├─ recite/               背诵题库 JSON，平铺存放
│  └─ img/               同上
├─ knowledge/            知识点 PDF，必须按科目分目录
│  └─ {科目code}/xxx.pdf
└─ release/              安装包
   ├─ apk/
   └─ exe/
```

## 每一项是什么

| 路径 | 说明 | 进不进 git |
|---|---|---|
| `index.db` | SQLite 索引。表结构在 `server/utils/db.ts` 的 `DDL`：`subjects`（科目）、`banks`（题库索引）、`knowledge_items`（知识点）、`admins`（管理员）、`ai_keys`（密钥）、`audit_logs`（审计）、`releases`（发布记录）。由 `scripts/migrate.ts` 或后台「同步索引」生成 | 不进（`index.db`、`*-wal`、`*-shm` 都已忽略） |
| `.auth-secret` | 会话 cookie 的 HMAC 签名密钥（32 字节随机数的十六进制，64 个字符），首次启动自动生成。删掉它 = 所有管理员立刻被登出（下次启动重新生成） | 不进 |
| `quiz/*.json` | 答题题库，**文件名前缀决定科目**。当前 11 份 1479 题（发电厂电气 3 份 / 电力法律法规 2 份 / 线性代数 6 份） | 进 |
| `recite/*.json` | 背诵题库，同样平铺、同样靠前缀识别。当前 1 份 73 题（电力法律法规） | 进 |
| `knowledge/{科目}/` | 知识点 PDF 原件。当前 `falv/` 下 2 份 | 进 |
| `release/apk/`、`release/exe/` | 后台「新建发布」上传的安装包 | 视体积决定 |

## 题库 JSON 格式

校验规则在 `shared/utils/bank-validate.ts`（2026-12-30 从 `server/utils/validate.ts` 原样搬来），后台上传、浏览器本地题库导入、Android App 的本地导入共用这一份。顶层是一个对象：

```json
{
  "meta": {
    "title": "线性代数-第一章行列式",
    "source": "线性代数练习题库 2026-2027-1",
    "note": "行列式性质、余子式、代数余子式与行列式计算"
  },
  "llm_prompt": "（给 AI 看的出题说明，可选，程序不使用）",
  "questions": [ … ]
}
```

单道题的字段（按现有 12 份题库 1552 题核实）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `type` | `'single'` \| `'multiple'` \| `'gap'` \| `'short'` | 单选 / 多选 / 填空 / 简答，只有这四种 |
| `title` | string | 题干。支持 LaTeX：行内 `$…$`、独立 `$$…$$` |
| `options` | `[{ key, text }]` | 仅选择题。`key` 是 A–Z 单个字母，至少 2 项，不能重复 |
| `answer` | string \| string[] | 选择题是选项 key 字符串（多选如 `"ABD"`）；填空是字符串数组（每空一个）或字符串；简答是非空字符串 |
| `analysis` | string | 解析 |
| `answerText` | string | 简答题的答案正文（背诵页用它） |
| `titleImg` / `answerImg` / `analysisImg` | string[] | 配图路径，如 `img/xxx.png`（相对于题库所在目录） |
| `titleCode` / `answerCode` / `analysisCode` | string | 代码块 |
| `sourceType` / `sourceIssue` | string | 来源标注，程序不使用 |

**必填**：`meta.title`、每题的 `title` / `type` / `answer`；选择题还要 `options`。其余可省。

## 知识点

- 只有两种：**PDF** 与**链接**，都记在 `knowledge_items` 表里；页面只提供下载 / 跳转，不做在线预览（用户定稿）。
- PDF 文件放在 `knowledge/{科目code}/` 下。**直接丢在 `knowledge/` 根目录的 PDF 页面上看不到**——跑一次 `npm run migrate` 会把它按文件名关键字归位并写进索引（判不出科目的用 `--knowledge-subject <code>` 指定）。
- 在后台上传的 PDF 自动落到 `knowledge/{科目}/` 并写索引，不需要额外操作。

## 题库 id 规则

`{mode}:{科目code}:{文件名不含 .json}`，例：`quiz:xiandai:线性代数_ch一`。规则在 `server/utils/sync.ts` 的 `bankIdOf()`，上传与同步索引共用，所以同一份文件不管怎么进来 id 都一样。

## 日常怎么改数据

| 想做什么 | 怎么做 |
|---|---|
| 新增 / 替换一份题库 | 推荐：后台「题库」页签上传（自动校验、落文件、写索引、记审计）。也可以直接把文件放进 `data/quiz/`（注意文件名前缀），然后到后台点「同步索引」 |
| 删除一份题库 | 后台删除；或直接删文件后点「同步索引」（它会清掉没有文件对应的索引行） |
| 新增知识点 PDF | 后台「知识点」子页签上传；或放到 `data/knowledge/` 根目录后跑 `npm run migrate` |
| 新增知识点链接 | 只能在后台添加 |
| 直接改了题库 JSON 的内容 | 到后台点「同步索引」（它按文件修改时间判断要不要更新索引里的题数） |
| 整库重建索引 | `npm run migrate`（只增改不删）；要清除失效行再点一次后台「同步索引」 |
| 备份 | 备份整个 `data/` 目录即可。`index.db` 可重建，`.auth-secret` 建议一起备份（否则恢复后所有人要重新登录） |

## 相关代码

- 文件读写的唯一入口：`server/utils/bank.ts`
- 索引查询与建表：`server/utils/db.ts`
- 索引同步：`server/utils/sync.ts`
- 题库校验：`shared/utils/bank-validate.ts`
- 建库脚本：`scripts/migrate.ts`
