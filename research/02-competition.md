# 02　哪些工作已经有人做了

## C01 先比较任务终点，再比较功能

依据 Q01 E01 E02 C13 C14 C12 C20

试题统一为“从同一段分别追问两个条件，把可兼容的部分写成一句，第二天前提改变，找出受影响句并交稿”。下表为文档和代码走查，无法据此排名体验或宣称缺失。格中“待核”表示没有核到足够证据；相同动词的作用对象可能完全不同。

|路径|分歧如何出现|汇合落点|之后变化时可依靠什么|切换与成本|
|---|---|---|---|---|
|Canvas Chat · C12|原句摘录再追问|多选汇入上下文|回到摘录与父节点|对照原位改写能力待核|
|有道云笔记 · C13|指定笔记或附件|原库补充或外部助手另存|历史版本与手动比对冲突|原库可沿用，外接另计安装|
|腾讯 ima · C14|围绕已有资料提问|摘录到笔记后扩写|旧答与正文的对应待核|资料已在库时免搬运|
|Hypothesis · C20|选文批注与回复|原页旁批注|失去定位可回看引文|侧重注释，未验证写回|
|KnowledgeFlow|已有长对话重组|主题树|再同步重建|浏览器手装，消耗对话额度|
|Vibe Learning|选文再问|复述修正后的图|回原回答|Mac 与 Claude Code|
|Resprout|节点与侧枝|主线和地图|分支回顾、JSON|本地 Node 与模型密钥|
|ChatGPT + 普通文档|从消息另起对话|人粘贴到文档|全文找词、文档建议|已有工具，粘贴有时间成本|
|Gemini Notebook|选资料提问|带引文的笔记|笔记可再作来源|依赖账号及引用处理|
|CaudalFlow|段落或整轮|多父上下文生成一答|旧节点仍供比较|模型与上下文成本|
|Forky|从分叉点演进|双亲节点和冲突|保留合并关系|[Python、npm、模型密钥](https://github.com/ishandhanani/forky/blob/2269988eedf446fc6edadb30f2774df6e294d7c6/README.md#L26-L64)|
|BranchBoard / ThoughtDAG|连线控制上下文|下一轮问题|变化提示或发送预览|本地工具、模型配置|
|dsh Session Git|会话分叉|主会话下一轮|合入进度与增量|宿主最低版本|
|Revise|多稿或对话改稿|文档中逐项建议|冲突提醒、人工决定|免费限量及付费层|
|Papilot|论文修订|文件及 Git|逐项审阅、回退|专业工具链|
|Obsidian + Smart Composer|主动引用已有材料|库内编辑|文件及外部备份|插件信任、模型费用|
|Jama|变更上游需求|下游人工复核|关系状态|建立并维护关系|

最强对照应按任务选。继续聊天比较 Session Git；制作成稿比较 Revise 加条件清单；笔记改写比较已有文档和 Obsidian；判断是否值得主动提醒则比较同一底稿有无依赖提示。不要用一个只画树的对手证明整套方案更强。

## C02 KnowledgeFlow 把对话改编为检索目录

依据 Q01 E02

[README 与示意图](https://github.com/whatoas/KnowledgeFlow/tree/175efc9e6accd31466a58286cb3e9ca903af7bb8) 和 [宿主控件查询](https://github.com/whatoas/KnowledgeFlow/blob/175efc9e6accd31466a58286cb3e9ca903af7bb8/content.js#L14-L23)。聊天输入框没有草稿时开画布、同步、展开节点、回原对话。同步借用当下聊天发整理请求，受已能获取的内容和额度制约。作者注明示意动画剪去了等待，全树可能重生成。图上的分类父子关系并非真实追问顺序。

价值在按概念回找。如果学生只是复习卡诺图，已经足够。若把“最新说法”直接当决策，同名主题下不同假设容易被压扁。复验时在先后两轮故意让预算反转，并保留历史金额，追查重建后是否还能定位两处原话。不能把 DOM 控件长期稳定视作产品前提。

## C03 Vibe Learning 已经把复述当成一次收束

依据 Q01 E02 E06

[说明与主分支实现](https://github.com/Tasihi89/vibe-learning/tree/a3c73c5c16fa22eee403c3c94f89847f91c055e7)、[复述页关联](https://github.com/Tasihi89/vibe-learning/blob/a3c73c5c16fa22eee403c3c94f89847f91c055e7/template.html#L946-L1014)。写问题→随讲解逐步看图→选字追问→把自己的复述与解释比较→修正后收录。此版本面向 Mac 本地和 Claude Code，不能笼统归为 ChatGPT 扩展。

实际查看[项目界面图](https://github.com/Tasihi89/vibe-learning/blob/a3c73c5c16fa22eee403c3c94f89847f91c055e7/docs/images/step.png)。机翼例子里当前箭头和旁文突出，其他步骤退灰，前后步与进度点留在图下方。它把解释节奏交给读者。对我们的启发是保留正在读的句子。阻止用户离开直至完成复述会给短查询添负担，且对照答案的正确性仍要验证。

## C04 Resprout 区分组织主线和更新文稿

依据 Q01 E02

[项目文档](https://github.com/JQINF/Resprout/tree/de49404a22686f9ab953f74be081f6fb987cf7e1)、[分支逻辑](https://github.com/JQINF/Resprout/blob/de49404a22686f9ab953f74be081f6fb987cf7e1/src/branch-manager.ts#L128-L143)。从问题或本地资料开始，划选派生、沿边比较、整理主侧、备份 JSON。首条派生边有主线规则，先问什么不等于最终认同什么。文档要求本地 Node 22.19+ 和自备密钥，联网检索另有依赖。

[项目截图](https://github.com/JQINF/Resprout/blob/de49404a22686f9ab953f74be081f6fb987cf7e1/assets/readme/resprout-overview.webp) 中定积分的两个高亮片段分别引向参数可调的曲线和另一种讲解，阅读、图示、通俗表达可以并存。长卡片自带滚动，与画布移动竞争。若要交出一句定义，应让当前正文稳定可见；检验缩小窗口后是否仍能判断选区与改动关系。

## C05 原生分支、资料笔记和普通文档是日常基线

依据 Q01 E03 E07

[ChatGPT 发布记录 Branch conversations on web](https://help.openai.com/en/articles/6825453-chatgpt-release-notes) 和 [Projects 分支](https://help.openai.com/en/articles/10169521-projects-in-chatgpt) 说明从一条消息另开对话可保留原线。将 A、B 两段粘到同一文档，加“仅限某条件”旁注，开建议模式，前提改变后搜索原值与相关词。已有工具完成这个动作的迁移成本极低。项目记忆环境和聊天分叉是两个维度，不承诺分支间严格信息隔绝。

[Gemini Notebook 官方帮助](https://support.google.com/gemininotebook/answer/16262519?hl=en) 说明可把回答保存为笔记，该页注明移除引用后可编辑保存的回答，笔记还能转为问答来源。它反驳了“聊天无法沉淀”。若编辑了引文所支撑的句子，应保留历史定位并提醒重新核实适用性。对照时测改写后能否还原证据，不能只测有没有引用图标。

[Obsidian Canvas](https://help.obsidian.md/plugins/canvas) 给出手动连线的灵活基线；[Smart Composer](https://community.obsidian.md/plugins/smart-composer) 支持引入库内材料和应用建议。已经在库内工作的用户有理由拒绝搬家。[Notion 官方历史演示](https://www.notion.com/blog/meet-the-new-notion-ai) 仅用作早期文档内改写范式，不能据其判断今天的能力上限。复验要允许被试用原有快捷键、模板及自己的整理方法。

## C06 多分支合并与改变提示已有直接先例

依据 Q01 E04 E06

- [CaudalFlow](https://github.com/caudal-labs/caudalflow) 从选句或整轮分叉，选至少两节点给比较或综合指令，文档称会带完整会话。复核[画布调用](https://github.com/caudal-labs/caudalflow/blob/aceea357be98c5fb37f49ab147e578bd9af03430/src/components/canvas/Canvas.tsx#L217-L239)及[摘要构造](https://github.com/caudal-labs/caudalflow/blob/aceea357be98c5fb37f49ab147e578bd9af03430/src/utils/systemPrompts.ts#L9-L39)后改判。此路径每个父节点仅取头五组，问题和回答分别截取前 200 和 300 个 UTF-16 码元。第六轮改判或末尾警告可能丢失，这是静态判断，未测网络请求。选择节点和选择可用原句差别很大。测试未采用的个人信息会不会被一起打包。Issue #27 应与当前文档对读。
- [Forky 合并实现](https://github.com/ishandhanani/forky/blob/2269988eedf446fc6edadb30f2774df6e294d7c6/core/conversation_tree.py#L148-L233) 与 [响应](https://github.com/ishandhanani/forky/blob/2269988eedf446fc6edadb30f2774df6e294d7c6/server/app.py#L551-L569) 有双亲、冲突信息与合成回复。模型给出一答和作者批准一项改动是两次决定。测试条件不同却表述相反的两个正确句。
- [BranchBoard](https://github.com/sidorovrv/BranchBoard) 在本地画布连入所需回答，可用 CLI 或密钥。[上下文计算](https://github.com/sidorovrv/BranchBoard/blob/670ac953a5fea3372fef82e875185df6ceb1e189/packages/core/src/context.ts#L40-L50) 有哈希和摘要版本校验。上游输入变动提示早有先例。检验不改文本但改变事实前提时的提醒粒度。
- [ThoughtDAG](https://github.com/chenxiachan/thoughtdag) 以连线决定下次输入，断线保留节点，支持预览请求。[dsh 指南](https://chenxiachan.github.io/thoughtdag/docs/guides/deepseek-harness) 说明可在宿主中组装上下文并交给宿主执行。还需确认重用过去材料时用户是否理解实际送出的内容。仅做可见上下文很难区别于此类工具。

## C07 dsh 已经能把分支结果带回主会话

依据 Q01 E02 E06

[Session Git](https://github.com/golemkit/dsh-session-git) 从回答分叉，在子线合回父会话，也能从主线选分支。默认排队，下一轮带入摘要，可立即唤起，重复合并默认只带新增部分。未合入的进展在输入框上方提醒。作者说明代理读取也会计入合并。[界面截图](https://github.com/golemkit/dsh-session-git/blob/main/assets/screenshot-1.png) 右栏可选摘要、完整或只要结论，树上标记未合并，左侧主会话仍在。状态必须告诉人合到了哪里。“模型已读”绝不能被产品显示为“作者采用”。

[dsh-synapse](https://github.com/liangmianya/dsh-synapse) 保留原会话为准，地图只保存布局与短预览，移动卡片不改变模型上下文。和 ThoughtDAG 对照，同样一根线可能表示位置、取材或实际输入。选用不同动词标出“从这里问”“下次带上”“已写进稿”。

Session Git 所查说明要求 Harness 0.2.1-rc.5 以上，研究机 npm 启动器为 0.2.1-rc.3，未升级、未安装或运行第三方插件。不能把截图当作本机兼容性验证。

## C08 Revise 和 Papilot 已经在审稿端收束

依据 Q01 E05 E06 E07

[Revise 在 ChatGPT 内编辑文档](https://revise.io/articles/edit-documents-in-chatgpt) 可唤起并打开文档、圈选、要求修改或建议、查看改动者与时间、接受拒绝或评论。默认直改与明确要求建议有差别。[多稿调和](https://revise.io/reconcile-drafts) 是另一个入口，设主稿、附其他版本、说明取舍偏好，兼容修改形成建议，事实、数值、日期等冲突提示人判断。厂商也承认可能遗漏。不能把两个入口描述成已验证的一键连续流程。

[价格页](https://revise.io/pricing) 所查月价显示免费、8 美元和 20 美元层级，免费 AI 有用量限制，具体权益会变。免费替代已经很强。验证应该让对照者加一张条件清单，测试两次改意后漏改几处，不能只和空白文档比较。

[Papilot 评审与保存说明](https://github.com/PapilotAI/papilot/blob/3080d60ac2229d6732b4723b1ea11dcc212718a0/docs/guide/review-and-save.md#L7-L24) 区分逐项判断、应用到磁盘、提交与同步，批量操作跳过部分带警告项。适合需要精确版本控制的专业作者。学习用户只维护一份私有稿时可合并“确认并写入”这一步，但要另列外发，避免把写进稿与发给他人混淆。

## C09 “插件”包含几种不能相互替代的接入

依据 Q01 E02 E08

|形态|已核实的能力|关键未知与否决条件|最小验证|
|---|---|---|---|
|ChatGPT 官方插件或应用|MCP 工具拿显式输入，返回结构化结果和嵌入界面|账号政策、授权、上下文范围、撤销授权；无依据承诺读取全部历史|用两段脱敏文本，验证只送所选、重开定位、自有文稿回读|
|网页扩展|KnowledgeFlow 展示了宿主控件接入|页面变化、权限信任、条款、历史覆盖；依赖后台提取则暂停|仅比较手动复制或明确用户操作的受限入口|
|DeepSeek Harness 插件|有会话控制、视图和交付物插件|预览版会变，用户是否已在该环境，Web 与 Desktop 差异|锁定版本和配置，空工作区测试分叉、重开与断开|
|Obsidian 插件|库内原稿与同步读改写能力|安装信任、文件改名与外部并发，课程交付认定|一次性测试库，移动文件后旧提案不得落错|
|自有 Web 稿件|由团队定义段落、版本、审核和导出|要搬材料、需服务与隐私成本、已有工具可能更快|同一任务统计转录耗时和拒绝迁移人数|

[OpenAI 界面协议](https://developers.openai.com/plugins/build/chatgpt-ui) 与 [连接测试](https://developers.openai.com/plugins/deploy/connect-chatgpt) 要区分测试隧道和提交时的公开 HTTPS，受账号及工作区政策约束。协议中的工具输入不能外推成全站历史访问权。[个人使用条款](https://openai.com/policies/terms-of-use/) 对自动抽取有约束，地区和合同需另核，不能把网页自动抓取列成必达路径。

按 [DeepSeek 官方说明](https://www.deepseek.com/harness/zh/) 与 [开源仓库](https://github.com/deepseek-ai/deepseek-harness) 暂把 dsh 解释为 DeepSeek Harness。只读核查 0.2.1-rc.3 随包 README.zh.md，dsh-api-session-controller 有会话历史，dsh-client-ui-conversation 有逐会话绑定，dsh-client-ui-deliverables 有改动文件审阅入口。未访问任何个人对话。能力存在不等于插件可无条件读取、跨版本稳定或写回任意文件。

[Obsidian 的插件安全说明](https://help.obsidian.md/plugin-security) 与 [Vault 文档](https://docs.obsidian.md/Plugins/Vault) 提示信任边界，异步生成期间文件可变，必须在实际处理时再次核对。不能拿文件路径或上一次读到的字符串直接覆盖。

更强反例是独立的 [Obsidian Vault MCP 扩展](https://marketplace.visualstudio.com/items?itemName=GuillaumePrvost.obsidian-vault-mcp)，其 Editing, visual review and undo 一节描述在 VS Code 预览差异、绑定库和预期版本、过期后重做、撤销前再比对。并非 Obsidian 官方插件，未实测。仅将确认包装成模型也能调用的操作，无法证明人真的审过。

## C10 如何判断商业机会和复用价值

依据 C02 C03 C04 C05 C06 C07 C08 C09

现有供给由宿主额度、用户自带密钥、本地工具与分档订阅共同支撑。免费软件仍有安装、上下文、调用和维护成本。个人用户可能只愿在交稿前使用一次，持续订阅的前提很弱。先看一周内同一稿件发生第二次有意义的修订，按发生机会统计，不能把首次生成数当留存。付费意愿先观察是否愿意把下一次真实任务换过来，以及愿意付出的迁移时间。

每次交付成本按所有尝试求和。输入用量×输入单价＋输出用量×输出单价＋存储及服务分摊，除以成功交出并通过核对的稿件数。零成功单列失败成本。做短摘句与整段历史两种回放，含重试。预算不足保留人工编辑与导出。价格、供应商和样本未定，不填虚构 ROI。

复用次序为先验证工作流，再评估库。现阶段只链接公开实现，未复制素材或代码。后续逐版本核对 LICENSE、第三方依赖、模型和商标条款；能看到源码不等于获得任意使用授权。
