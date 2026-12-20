# GitBrain Web 发散基础版

> 本文保留发散交互与回归场景。[下一阶段](convergence.md)说明收束、语义检索、联网和摘录。

这个版本验证一个问题。读者在读一份长文时，能否随时深入某个概念，再回到原句继续写作？一条追问默认停留在原文旁。读者决定深入后，再把问答放到右侧，作为独立文稿编辑。

## 从一份 PRD 开始体验

按 [README](../README.md#启动) 启动 Web。以下示例需要配置模型。测试连接、生成和追问可能计费。没有密钥时可直接打开 `/#demo` 试用已有文稿，或运行文末列出的自动化测试。

1. **打开话题**。输入「写一份学习工具 PRD，首期 Web 优先。用二级标题列出目标用户、产品形态与验收标准」。按 Enter，确认回答逐步写入可编辑的母节点。
2. **并行追问**。划选「Web 优先」，问「如果改成浏览器插件，哪些假设会改变？」。点击画布空白处，去另一段划词并直接按 Enter 请求解释。点击第一处黄色高亮，应该能看到生成进度或原回答。
3. **展开一条分支**。在第一条回答里再划词。按 Enter 继续在浮窗里问，或点「追问并展开」。已有完整回答时可直接点「展开为节点」。右侧节点应包含全部轮次，连线从原选文首行出发。修改右侧正文后，左侧原文和问答仍保持原样。
4. **回到大纲**。收起母节点，确认总标题和各级标题仍可见。单独展开「验收标准」。被隐藏的正文仍属于文稿，导出时不应丢失。删除右侧节点后，可通过画布工具里的「已删除节点」恢复它。
5. **写回与交付**。点击原高亮，在浮窗中编辑一条答复，再选择「替换选区」或「追加到段后」。点击「保存」，查看版本记录并导出 Markdown。导出只包含当前节点的标题和正文。另一节点的独立修改不会同步写回。

也可以用一道数学例题验证。选中一道带有定义域限制的公式，要求模型说明条件。更改原题条件后重新提问，检查模型是否使用新条件。公式、列表和选择范围的处理细节见[编辑器交互说明](editor-and-chatgpt.md)。

## 与初版 PRD 的差异

| 议题 | 当前行为 | 尚未覆盖 |
| --- | --- | --- |
| 主界面 | 居中输入开启话题，直接进入画布。每个节点都是 Markdown 编辑器，可进入专注模式 | 独立的跨节点审阅工作区 |
| 原文与分支 | 已完成的问答自动留存，点击高亮重开。节点展开时复制问答快照 | 展开后双向同步、跨节点变更比较 |
| 取材 | 本机综合章节、选区、关键词、向量和已确认的决策。可查找当前画布 | 跨话题召回、可靠的自动矛盾判定 |
| 收束 | 划词、当前节点、多个节点均可整理为知识笔记、文稿或决策 | 逐句归因、多文档原子提交 |
| 宿主 | Web 可运行。浏览器扩展和 Obsidian 可输出手动摘录，dsh 保留宿主适配 | dsh 实机联调、官方 ChatGPT 应用、跨设备同步及多人协作 |

## 实现与数据流

| 路径 | 职责与边界 |
| --- | --- |
| [Topics](../apps/web/src/Topics.tsx) → [Board](../apps/web/src/Board.tsx) | 话题路由、画布视野、节点布局、来源连线和删除恢复。放大、折叠和移动不改正文 |
| [NodeEditor](../apps/web/src/main.tsx) → [编辑器模块](../apps/web/src/features/document/README.md) | 每个节点持有独立的 Tiptap 编辑器。正文、源码和公式展示共享同一份草稿 |
| [Writer](../apps/web/src/features/document/Writer.tsx) → [生成任务](../packages/runtime/src/generation.ts) | 首轮和续写按流写入。手改或转向会取消旧任务，写入前复核请求和文稿快照 |
| [Assistant](../apps/web/src/features/document/Assistant.tsx) → [分支管理](../apps/web/src/features/document/branches.ts) | 浮窗管理交互，节点持有按选区区分的请求。收起浮窗保留任务，同一节点正文变化时取消旧请求 |
| [本机接口](../apps/web/vite.config.mjs) → [消息组装](../apps/web/messages.mjs) → [段落筛选](../packages/runtime/src/relevance.ts) | `/api/assist` 为新建话题和续写返回流式文本，为划词追问和收束返回完整答复。模型服务及会话密钥由 [模型配置](../apps/web/model-session.mjs) 管理 |
| [草稿](../apps/web/src/features/document/workspace.ts) → [版本存储](../apps/web/src/store.ts) | 草稿按标签页暂存并保留本机恢复副本。点击保存时，在 IndexedDB 事务内检查基线版本，再追加当前节点的版本 |

### 使用时需要知道的边界

- 已完成的问答和画布布局保存在当前浏览器。后台追问只在当前页面运行，刷新或离开页面不会自动续跑。切换本机端口或浏览器后，原有数据不会自动出现。
- 删除节点会保留草稿和版本供恢复。删除分支会移除这条问答记录，已经复制出来的节点和已写入文稿的文字仍保留。
- 折叠只影响显示，隐藏的段落仍可能参与当前节点的上下文筛选。原文被删除后，已保存的问答仍可能引用旧内容。
- 本机服务需要 Vite 开发或预览进程。纯静态文件无法提供模型接口。新增模型密钥不会写入仓库。团队成员需各自在本机配置。
- [M0 契约测试](../tests/m0/handoff.test.ts) 验证参考实现。Web 当前使用自己的节点存储与编辑器位置，跨宿主写入仍需完成位置转换和版本复核。

## 回归检查

在仓库根目录执行 `npm run check` 和 `npm run test:e2e`。浏览器用例使用受控响应模拟延迟和失败，真实服务的鉴权、计费和回答质量需要单独验证。

| 场景 | 测试入口 |
| --- | --- |
| 并行追问、连线定位、章节折叠与节点恢复 | [outline.spec.ts](../tests/outline.spec.ts) |
| 问答留存、位置映射与递归展开 | [branches.spec.ts](../tests/branches.spec.ts)、[canvas.spec.ts](../tests/canvas.spec.ts) |
| 公式、Markdown、阅读视野和显示设置 | [markdown.spec.ts](../tests/markdown.spec.ts)、[reading.spec.ts](../tests/reading.spec.ts) |
| 流式转向、上下文与模型会话隔离 | [topic.spec.ts](../tests/topic.spec.ts)、[relevance.test.ts](../tests/relevance.test.ts)、[model-session.test.ts](../tests/model-session.test.ts) |
| 保存、恢复、导出及并发冲突 | [workflow.spec.ts](../tests/workflow.spec.ts) |
