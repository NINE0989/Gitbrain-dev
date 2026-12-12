# GitBrain · 产品研究与需求评审稿

**[打开研究地图](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/)　[开题原案逐页对照](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#D00)　[试一次笔记演示](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#D82)　[20 项功能的出处](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#S06)**

本分支是个人提交给小组讨论的研究稿。基线为 GitBrain-IKB.html 所示 PRD v0.2，研究稿为 0.3。没有变更小组的产品决定，也没有实现正式应用。无需安装即可查看地图。也可下载 [GitBrain.html](./GitBrain.html) 后用浏览器离线打开，外部文献链接需要联网。

## 第一次看，先从一段学习笔记开始

学习 Transformer 时选中“缩放点积注意力”，从同一解释分别问为什么要缩放、softmax 有什么用。可以读完就关，也可以把有用的句子改成自己想写的解释。接受之前，笔记还是原来的版本。接受之后，能从新版本找到当时的问题。

这条路径来自开题第 2、7–10 页和讲稿。演示文字是固定示例。把两条回答摘句后合写、改变前提时复核相关段落，是研究提出的建议。每张功能卡顶部都说明和原案是什么关系。地图中的研究节点、连线和小组评议服务于本次评审，独立于产品里的探索图谱。

## 本轮建议

- **先验证原位学习。** 让同一位学习者用日常工具和候选方案完成提问、局部改写、拒绝与来源回看。记录误改、漏项、时间和第二天能否解释。单次问完即可离开。
- **把“收束”拆开比较。** 回到主对话、得到一个摘要、写进指定位置、改意后复核已有结论是四种结果。[竞品矩阵](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#C01) 和 [替代方案](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#D81) 按任务终点比较。能画树或合并不足以证明有独立价值。
- **先比较入口。** 以个人 Web 笔记作为对照基线，另测 ChatGPT、dsh 或 Obsidian 哪种入口真正省去操作。核实宿主、权限、版本与课程交付条件后才选定。详见 [D02](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#D02) 和 [T04](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#T04)。
- **把额外工作算进成本。** 手动标记依赖如果比重看笔记费力，就退回普通修订与来源回看。与强替代同场比较，保留不值得做的结论。

## 阅读和复核

|想解决的问题|研究底稿|
|---|---|
|原案、讨论、研究建议如何区分|[00 开题与功能出处](research/00-baseline.md) · [01 证据与方法](research/01-evidence.md)|
|已有工具能做到哪一步|[02 竞品与入口](research/02-competition.md) · [03 用户需求与方案取舍](research/03-decisions.md)|
|怎么设计、实现和验收|[04 PRD 与 F01–F18](research/04-prd.md) · [05 工程约束与风险](research/05-contracts.md) · [06 访谈、测试与分工](research/06-validation.md)|
|为什么要质疑重开聊天、学习效果与作者判断|[07 重开实验 F19](research/07-restart.md) · [08 上下文研究](research/08-context.md) · [09 学习与来源](research/09-learning.md) · [10 写作与决策](research/10-writing.md)|
|市场依据与下一轮取舍|[11 用户行为与探索界面](research/11-exploration.md) · [12 结论、演示与 F20](research/12-synthesis.md) · [13 评审与修正](research/13-review.md)|

可从 [S01 功能架构](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#S01) 或 [T05 验收表](https://gitbrain-discovery-map.early-crown-8975.chatgpt.site/#T05) 逆向检查。F01–F12 与 F15 为建议首期，F16–F18 为后续候选，F13、F14、F19、F20 为可单独取消的实验。各项都应结合 S02–S05 阅读。27 个验收场景是待执行的产品测试，前 13 项对应第 14 页讲稿。

本轮证据来自开题、公开研究、产品资料、公开实现、个案和合成反例。没有开展独立目标用户访谈、全量竞品实机横评或真实模型效果对照。不能由此估计市场份额、支付意愿或长期学习收益。研究里用到的其他算例是测试材料。

## 怎样一起评审

1. 在地图中单击选中，双击阅读。拖空白平移，滚轮缩放，使用顶部阶段导航或 Ctrl / ⌘ + K 搜索。点“回溯依据”看由来，点“查看影响”找受影响的规格。图上只显示当前视图能容纳的关系，详情保留完整关联。
2. 对具体条目写质询、补充、评价或编辑提案。也可单击一个节点后选“关联提案”，再选目标并说明理由。评议保存在当前浏览器，**不会实时同步**。换设备或清除浏览数据前导出 JSON，交给同伴导入。离线文件和在线站点的本地记录各自独立。
3. 只交换脱敏内容。不要把个人聊天、学号、密钥、原始访谈或未获许可的资料放进公开仓库。导入会跳过相同记录，原稿改变时重新复核。评议不会替换研究原文。
4. 经讨论后在自己的分支改对应 Markdown，补充依据和反例，保留条目编号，重新生成地图。更新在线展示需要另行发布。当前链接是一个经核对的静态版本。

## 维护与复验

使用近期 Node.js 即可，无第三方依赖。在仓库根目录执行。

```sh
node map/build.mjs
node map/build.mjs --check
node checks/counterexamples.mjs
```

每个二级标题以唯一编号开头，下一段的“依据”列出直接上游，Q01 为研究起点。构建会检查引用存在、无环、每项功能能追到问题、事实、推论、需求、原案对照与测试表。反例脚本分别检查重复文本定位、摘要截断和条件变化下的错漏。脚本验证的是构造规则。真实用户、产品性能、模型输入和权限仍需按测试计划独立验证。
