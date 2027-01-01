# 一段文字怎样成为文稿

**试一次改主意。** 划选「首期产品形态」，追问“如果先做插件呢”，展开右侧节点。回到原文写下“Web 优先，验证两种插件”。导出的 PRD 只保留采纳的结论，讨论仍可回看。

## 用户看见什么

1. **阅读与转向。** 首页输入后按 Enter，首答流入可编辑的 Markdown 节点。借鉴 Skydive 的连续交互，读完再改主意也能续写。手改或输入新方向会停止旧的正文生成，已写内容保留。
2. **划词与分支。** 选中即可继续扩选、删除或按 Enter 求解释。收起浮窗保留后台追问，点浅黄高亮重开。浮窗内再问仍留在分支，明确点「展开为节点」才复制到右侧。两份内容此后独立编辑。
3. **收束与交付。** 划词局部整理，归并写回上一级，吸纳整合下级，多选新建文稿。模型自行组织笔记、文稿与决策。逐项开关增删，接受后才写入。归并与吸纳只更新目标节点，保留所有来源节点及其父子关系。决策可替代、撤回，冲突由人核对。逐句归因和跨节点原子写入尚未完成。

## 开发时从哪里看

| 用户动作 | 入口与边界 |
| --- | --- |
| 开启话题、移动视野 | [Topics.tsx](../../apps/web/src/Topics.tsx) 管首页与话题，[Board.tsx](../../apps/web/src/Board.tsx) 管布局、连线、视野和回收。位置变化不会改变取材范围。 |
| 改正文、追问、保存 | [main.tsx](../../apps/web/src/main.tsx) 为每个节点装配 Tiptap 编辑器。[document](../../apps/web/src/features/document/) 管选区、公式、分支和流式写入。[store.ts](../../apps/web/src/store.ts) 按节点校验版本。 |
| 选择材料、生成、确认 | [runtime](../../packages/runtime/src/) 处理调度、分支历史、收束和决策。[convergence](../../apps/web/src/features/convergence/) 连接编辑器，确认前复核来源、目标和版本。 |
| 可选摘录导入 | [core/v1](../../packages/core/src/v1/ports.ts) 定义嵌入、检索、搜索、摘录和工作区五类接口。[bridge](../../packages/bridge/src/index.ts) 校验摘录，[PasteBridge](../../apps/web/src/features/bridge/PasteBridge.tsx) 负责预览和确认。 |

dsh 侧重宿主模型与会话，ChatGPT / Codex 通过 MCP 工具呈现内联画布，Obsidian 侧重笔记、白板与内部链接。各端的实现和验证范围见[插件分支说明](plugins.md#现有插件)。`GitBrain/1` 仅用于可选导入。

## 三层分工与生成时机

- **本地规则**从当前草稿选取标题、邻文、近期要求和有效决定。转向后旧回答不能覆盖手改。
- **本地小模型**在输入停顿后预取。[local-inference](../../packages/local-inference/src/) 在 Worker 中运行 BGE 中文 INT8，[retrieval](../../packages/retrieval/src/) 结合关键词和向量排序。可选运行 `npm run model:install`，缺少权重仍可按关键词查找。
- **远程大模型**在明确发送或生成预览时使用。[本机网关](../../apps/web/vite.config.mjs) 经 [providers](../../packages/providers/src/) 组织请求。支持的模型可按需联网并保留来源。详见[联网与引用](../convergence.md#联网与引用)。

> 版本和正文向量保存在 IndexedDB，布局、分支和决策在 localStorage，草稿按标签页暂存并有本机恢复副本。不同端口、浏览器或设备之间不会自动同步。密钥不要放进前端、截图或报告。
