# GitBrain · 产品研究与功能定义

**[打开完整工程地图](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html)**　[核对组长原案](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#D00)　[试一次笔记演示](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#D82)　[看哪项功能来自哪里](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#S06)　[原型走查](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#T13)

这是个人提交给四人小组的 **0.4 研究评审稿**，基线为 GitBrain-IKB.html 中的 PRD v0.2。产品定位、优先级、插件形态和效果均待团队验证。当前工作为调研、需求与功能定义，尚未开发正式产品。

上方链接用 GitHub HTML Preview 加载本分支固定提交中的单文件，无需安装。网络不便时可[下载同版 HTML](https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html)后用浏览器打开。也可在本分支 [GitBrain.html](./GitBrain.html) 页面选择 Download raw file。外部文献须联网查看。旧版展示站仍为旧稿，本轮请转发上方链接。

## 建议先讨论的产品问题

学习 Transformer 时，读者选中「缩放点积注意力」，可能只想看懂后继续读，也可能分别追问缩放原因和 softmax 的作用。真正值得验证的是，作者能否把自己认可的内容写回正确位置，过几天还能说清这句话依据哪一次回答、哪份资料，前提变了又该检查哪里。

1. [D00 开题对照](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#D00) 和 [D82 同一篇笔记](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#D82) 还原第 2、7–10 页的目标与路径。固定的解释和操作是研究演示。另列的算例属于合成测试材料。地图上的研究连线和评议仅供组内评审，产品内的探索图单列为 F16。
2. [C01 竞品矩阵](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#C01) 和 [D87 四条竞争路线](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#D87) 比较普通复制加旁注、单条回答直接改写、跨支择句、自己先写再补出处。建议短任务随时结束，仅当使用者主动选择第二条材料才扩大取材区。用 [T11](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#T11) 隔离多选效果。
3. [F07 多支取舍](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#F07) → [P07 勾选材料](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#P07) → [P08 选择目标](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#P08) → [P09 审核](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#P09) → [P37 写入](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#P37)。用 [K05 固定内容](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#K05) 走一遍。故意撤回一条材料、删除原句或丢掉回执，再分别检查下一步。
4. [D90 插件选择](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#D90) 先查用户最终维护哪一份稿，把个人 Web 笔记作为验证基线。ChatGPT、dsh 与 Obsidian 分别比较授权、搬运、重复使用和隔天重开。dsh 暂按 DeepSeek Harness 研究，具体宿主与版本待核。
5. [R03 取舍记录](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#R03) 和 [T14 回找任务](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#T14) 保留可能更简单的解法。若置顶、搜索和人工修改已经满足需要，就没有充分理由增加图谱、跨段提醒或新插件。另用 [T15](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#T15) 检查更快写成是否伴随更好的理解。

## 这份稿件覆盖什么

所有底稿在同一张画布上有固定位置。307 个节点包括 23 个研究问题、58 个证据节点、16 个竞品分析节点、40 个推论、13 个需求假设、61 个设计与取舍节点，另有 20 项功能、46 个界面状态、6 个组件与内容约束、6 个跨功能约束、15 个验证节点和 3 个评审与风险节点。一个证据节点可能涉及多份材料，同一份来源也可能被多次引用。节点数不能代表样本量或市场强度。

|想解决的问题|研究底稿|
|---|---|
|原案、讨论、研究建议如何区分|[00 开题与功能出处](research/00-baseline.md) · [01 证据与方法](research/01-evidence.md)|
|已有工具能做到哪一步|[02 竞品与入口](research/02-competition.md) · [03 用户需求与方案取舍](research/03-decisions.md)|
|怎么设计、实现和验收|[04 PRD 与 F01–F18](research/04-prd.md) · [05 工程约束与风险](research/05-contracts.md) · [06 访谈、测试与分工](research/06-validation.md)|
|为什么要质疑重开聊天、学习效果与作者判断|[07 重开实验 F19](research/07-restart.md) · [08 上下文研究](research/08-context.md) · [09 学习与来源](research/09-learning.md) · [10 写作与决策](research/10-writing.md)|
|市场依据与下一轮取舍|[11 用户行为与探索界面](research/11-exploration.md) · [12 结论、演示与 F20](research/12-synthesis.md) · [13 评审与修正](research/13-review.md)|
|阅读、选材、对照机制的证据与备选|[14 阅读研究](research/14-reading.md) · [15 替代路径与实验](research/15-alternatives.md) · [16 分支、比较和回查](research/16-branches.md)|
|画稿时要呈现哪些动作和退路|[17 主路径 P01–P20](research/17-screens.md) · [18 边界 P21–P44](research/18-exceptions.md) · [19 需求与反驳](research/19-findings.md)|
|高保真交接与跨日回找|[20 组件、固定文案与走查](research/20-handoff.md) · [21 中文产品、公开评价、P45–P46 与验证](research/21-return.md)|

[S01 功能架构](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#S01) 将 F01–F12 与 F15 列入首轮原型，其中 F07 只在多支组启用。F16–F18 为后续候选，F13、F14、F19、F20 为独立实验。S02–S05 适用于全部功能。[T05 验收表](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#T05) 前 13 项对应原案第 14 页讲稿，共列 27 个待执行用例。[T13](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/fc034a58982edabf02b3693d0eb37f626d2af60c/GitBrain.html#T13) 的 11 条路径供组员核对画面与操作，界面框图是位置说明。

证据来自开题、公开论文、产品文档、公开实现、评价个案与合成反例。本轮未做独立目标用户访谈、全量竞品实机横评、真实模型效果或纵向学习实验。市场规模、迁移意愿、收益和付费均未知。

## 在图上一起评审

- 单击任一节点就地展开详情，点“钉住对照”再选另一节点。点编号沿依据或影响跳转。上个节点恢复前一处，关闭回到原画布。直接复制地址栏可分享当前原稿节点。
- 拖空白平移，滚轮或双指缩放，拖节点临时整理。总览放大分区，回起点重排。按 Ctrl / ⌘ + K 搜编号、词句或竞品。实线表示论证依据，虚线表示界面动作，“转场”可单看画面之间的关系。远距离线条弱化，详情列出直接关系。
- 质询、补充、评价、编辑与关联提案单独记录，**不会实时同步，也不改写底稿**。用导出与导入 JSON 交换，共同复核后在个人分支改底稿。重复记录跳过，原稿变化会提醒复核。个人拖放位置不写入研究数据。
- 在线预览使用第三方共享站点，仅适合查看公开稿或试用脱敏评议。正式讨论建议下载本地版。在线、离线和不同浏览器的记录相互独立，清除浏览数据前先导出。请勿输入或提交个人聊天、学号、密钥和原始访谈。

## 维护与验证

保留原条目编号。每个二级标题以唯一编号开头，下一段的“依据”列直接上游。新增节点在 map/areas.json 中安排一次位置。P 类条目写清画面、交互、验收与转场，在 map/inspector.js 中补示意文案。

在根目录用近期 Node.js 执行，无运行时第三方依赖。

```sh
node map/build.mjs
node map/build.mjs --check
node checks/counterexamples.mjs
```

构建检查引用、循环、地图覆盖、每项功能的研究链和验收、界面可达性、返回正文及 T13 相邻步骤。反例脚本检验同句误定位、摘要截断和条件变化。它们不能证明产品达到用户体验或工程指标。更新时先提交新版 GitBrain.html，再把本页链接中的固定提交号替换为已验证的新版本。
