# 01　研究问题与证据底稿

## Q01 我们究竟要帮助谁完成哪一步

主体资料核对至 2026-12-12，次日补充中文笔记产品与回找任务。从 D00 的原案对照出发，决策单位定为“一篇学习笔记中的一次取舍”。先问用户最后留下了什么、何时改变过想法、损失发生在哪里，再研究聊得长不长。若主要损失在找回旧答案，搜索和归类即可；若主要损失在推翻前提之后，才需要跟踪依赖。

用最近一次事件回放识别任务，按从原始资料到判断的链条评审，再用固定材料做受控比较。参考 [GOV.UK 深访指南](https://www.gov.uk/service-manual/user-research/using-in-depth-interviews) 的开放追问与实例法，以及 [任务可用性测试](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) 的观察方式。对四人组尤其重要的是给每个增加工作量的机制设置退出条件。

- 范围包括学习中理解与修订、跨支比较、交稿前改意、宿主接入与现有替代。筛选标准为能替代至少一个完整动作，或能反驳关键假设。主动搜寻 merge、reconcile drafts、suspect links、ownership、branch context、apply edit 及三条种子链接。未做市场穷举。
- E 为可核查观察，C 是按工作流整理的一手产品证据，I 为推论，N 是待验证需求，D 是设计取舍，F 是拟议功能，S 是跨功能契约，P 是界面状态，K 是组件与内容约束，T 是验证，R 是风险和复审记录。每节“依据”指向直接输入，可沿反向找到受影响的决定。规格中的数值如未另注明均为待测项目目标。
- 截图、说明书、实现、用户个案和研究回答不同问题。界面图只能说明呈现，静态源码只能说明存在相关路径，作者自述不能证明稳定工作，Issue 不能说明普遍程度。未声称登录竞品、开展目标用户访谈、测得效率、证明市场独占或批准开发。

## E01 开题报告回答了写回哪里

依据 Q01

[公开原稿快照](https://github.com/NINE0989/GitBrain--/blob/258d3feadc80afaa9cc3d056f0481a58702d119c/index.html) 与本地开题材料按字节比对相同，SHA-256 为 5609e7fd1ce8e729a0dae47b497090a365b2022bd7c8481161806a6b416f42cc。两份文件不能算两条独立验证。该账号另一个 [GitBrain 首页](https://github.com/NINE0989/GitBrain/blob/8f75abc05e096a5460aa330112406812fa7d9c77/src/app/page.tsx) 在所查提交仍是 Next.js 初始化页。没有足够证据判定旧项目是灵感来源，更不能据此认定已有可复用引擎。

另查到该账号 [MusicShader 的 README](https://github.com/NINE0989/chuyan) 提到多代理生成、质量检查以及中间结果未充分呈现带来的排查困难。它提供了另一种可能的使用情景，即从多轮中间产物回看最终取舍。没有直接证据证明这就是 GitBrain 的起点。值得向发起人核实，上个项目最难处理的是找回对话、合并方案，还是修改已产出的作品。

第 2–3 页及备注聚焦桌面学习者持续维护自己的笔记。第 6 页列出编辑保存、划词、追问、提案审核、版本等优先级。第 7 页选中一个术语，第 8 页示意改写整句，这之间缺少扩大目标范围的确认。第 9 页描述按父链传递上下文。第 10 页给出恢复历史的意图。第 14 页备注列 13 个验收场景。这些概念图和拟议指标均不等于运行结果。第 6 页与第 14 页对恢复的阶段有歧义，见 D03。

## E02 团队新增的两个问题和课程约束

依据 Q01

团队讨论把反复修正想法和形成最终作品放在一起，载体仍开放。这里仅保留产品问题，不归属个人。开题明确维护原笔记。后续讨论是否还需要继续向 AI 提问或从零交稿，仍应单独验证。向发起人核实应请其展示一次原始材料、改变主意的位置和最后交付物，并追问哪一步最希望省去。

课程介绍 PDF 物理 19 页（页脚 12）区分平时与期末各 50%，平时作业提及 Gitee，期末为自选网络应用、设计文档与展示，建议两人组队。未见硬性人数上限，按当前四人规划，核实课程登记与插件单独交付是否被接受。物理 12、23 页强调协作、Git、测试、部署以及调研→需求评审→设计→工程→复盘。课上示范技术不直接等于指定栈。开题八周是估计，未获实际截止日。原件由团队保管。

## E03 会问概念，未必会回写

依据 Q01

[HEPI 199 调查与加权表](https://www.hepi.ac.uk/reports/student-generative-ai-survey-2026/) 的调查由 Savanta 于 2025 年 12 月对英国 1,054 名全日制本科生进行，Kortext 赞助。[报告图 4](https://www.hepi.ac.uk/wp-content/uploads/2026/03/HEPI-Report-199-Gen-AI-Survey-2026.pdf#page=13) 中 2026 一列，61% 报告用 AI 解释概念。它让“解释”成为值得招募观察的行为，未测出分支、回写、反复改判之间的转换率。不能代替中国大学生样本或推算付费市场。必须同时招募获得答案即结束的人。

## E04 分支带来比较机会，也增加整合工作

依据 Q01 Q03

[CanvasConvo 预印本 v1](https://arxiv.org/html/2605.15848v1) §6.3.1–2、6.5、7。24 人五天，165 个会话、1,225 条消息、79 个新分支（含 15 个子分支），93 次分支导航。存在引导任务，分支与会话的统计单位不同，不能相除当渗透率。P3 提及整合困难，P11 认为切换足以比较。有人靠提示模板转移总结。作者也提出借鉴 Git 合并。短期原型、样本和任务限制了外推。

由此分开记录“回去看”“把两边并列比较”“把两边共同写进一段”的次数与结果。如果仅第一项高频，便没有证据要求用户维护一套决策表。

## E05 人工接受未必意味着理解或认可

依据 Q01

[Buçinca 等，2021](https://arxiv.org/abs/2102.09692) 的 AI 辅助决策实验（199 人）发现部分强制思考的设计降低了对错误建议的依赖，但最有效的设计主观评价偏低，个体差异存在。研究任务不同于写笔记。不能由此要求每次接受前都答题。

[Who Owns the Text?](https://arxiv.org/html/2601.10236v1) §4、§5、§8 与解释限制，176 人线上研究，辅助情境下较低的主观负担和归属感可能同时出现，写作任务与辅助方式混杂。故在同类任务中分开测错误采纳、表达所有感、能否解释和耗时。没有依据声称本产品提高长期学习成绩。

## E06 真实反馈中的四种摩擦

依据 Q01

按议题定向查阅公开 Issue 正文。以下是自选样本中的请求，时间与版本可变化。没有把关闭的请求计作当前缺陷，也没有按票数代替需求强度。

- [CaudalFlow #27](https://github.com/caudal-labs/caudalflow/issues/27) 曾希望从整轮直接分出新对话。该请求已关闭，现行文档已列出整轮入口。若某段必须先精确选字，完整回答反而难用。检验“整轮”和“摘句”两个入口。
- [Papilot #412](https://github.com/PapilotAI/papilot/issues/412) 担心新任务丢失前文，希望自主选接续方式。默认隔离可避免串线，却可能迫使用户重述。把将带走的材料摊开给用户看。
- [Papilot #407](https://github.com/PapilotAI/papilot/issues/407) 描述导师和多作者逐稿审阅、署名返回、作者逐条决定的需要。外发净稿与内部过程有不同读者。不能据此要求学习者用 Git，或推导首期必须做实时协同。
- [Vibe Learning #9](https://github.com/Tasihi89/vibe-learning/issues/9) 涉及 Windows 使用诉求及分支差异。说明进入成本应实测。主分支文档不能自动外推到其他分支。

## E07 三种可以迁移的机制

依据 Q01

[Jama 的关系状态](https://help.jamasoftware.com/ah/en/manage-content/coverage-and-traceability/relationships/relationship-status-indicator.html) 将缺失关系与因上游变化产生的待检查关系区分开，[变更影响分析](https://help.jamasoftware.com/ah/en/manage-content/change-requests/create-change-request-impact-analysis.html) 列出下游。可迁移“人检查后解除”，但这要求事先建立关系。学生是否肯花几秒关联一个前提是单独的风险。

[Upwelling 作者访谈与原型](https://www.inkandswitch.com/upwelling/) 记录了写作者另存副本、避开实时旁观的行为以及密集修订的阅读困难。借用私有试写和净稿切换，不把专业出版经验当作学生画像。[Patchwork 原型](https://www.inkandswitch.com/patchwork/notebook/2024-version-control/07/) 已探索 AI 分支的部分合并。

[Google Docs 建议模式](https://support.google.com/docs/answer/6033474?hl=en) 提供接受与拒绝、预览。审批必须面对具体增删。[Git revert](https://git-scm.com/docs/git-revert) 用新记录保留撤回轨迹。这里借其保留历史的原则，整篇恢复不等价于反向应用某个提交。

## E08 文字定位和版本保护解决不同问题

依据 Q01

[W3C Web Annotation §4.2.4–5](https://www.w3.org/TR/annotation-model/#text-quote-selector) 支持原文和前后文，纯位置对改动敏感。[RFC 9110 §13.1.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1) 的 If-Match 强比较可保护目标资源的条件写入。文稿未变不代表其外部依据仍然成立。版本、位置、依赖、来源可信度要分别处理。
