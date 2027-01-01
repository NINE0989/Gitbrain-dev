# 插件开发与架构适配指南

## 现有插件

Web 在 `main` 维护。三个插件分支独立验证和发布，按宿主选择对应文档即可。

| 宿主 | 代码与安装 | 验证范围 |
| --- | --- | --- |
| dsh | [feat/dsh-plugin](https://github.com/NINE0989/Gitbrain-dev/blob/feat/dsh-plugin/apps/dsh/README.md) | 宿主工作区、模型接入、分支与结论回传 |
| ChatGPT / Codex | [feat/chatgpt-plugin](https://github.com/NINE0989/Gitbrain-dev/blob/feat/chatgpt-plugin/apps/chatgpt/README.md) | MCP 工具、内联画布及各客户端的接入条件。Codex 的[团队插件市场](https://github.com/NINE0989/Gitbrain-dev/tree/codex/gitbrain-marketplace)单独发布 |
| Obsidian | [feat/obsidian-plugin](https://github.com/NINE0989/Gitbrain-dev/blob/feat/obsidian-plugin/apps/obsidian/README.md) | 桌面 Vault、Markdown、白板与内部链接 |

下文记录首轮 dsh 与 ChatGPT 的设计取舍和验证步骤。主线中的早期选区原型只覆盖部分接口。当前安装方法和支持范围请以上表中的分支说明为准。

## 最初的适配目标

**插件交付的是 GitBrain 的交互。** 用户留在宿主里完成提问、阅读、修改、分支探索和收束。Web 继续作为独立产品与交互基准。两端都要验证真实工作区，剪贴板往返不计入插件验收。

## 哪些能力由谁提供

| 环节 | [02　dsh](dsh.md) | [03　ChatGPT](chatgpt.md) |
| --- | --- | --- |
| 入口与界面 | 从 dsh 进入 [独立主面板](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-layout/README.md)。插件加载 GitBrain 编辑器和画布。 | 用官方插件调用 MCP 工具，返回内联组件，由用户展开全屏。画布操作限于组件内部。 |
| 生成与上下文 | GitBrain 选择材料、构建消息，Host 插件走已配置的模型路由。独立验证取消和重连。 | 优先让 ChatGPT 在对话中生成并调工具。组件需要独立生成时，可调用 GitBrain 服务。两条路径的控制权和费用不同。 |
| 版本和状态 | 首选插件自己的项目存储。宿主工作区或会话提供关联标识，重开恢复。验证宿主生命周期与访问范围。 | 服务端按用户和项目保存文稿、图和版本。组件快照仅记视野、所选节点等临时状态。不得把会话 ID 当授权。 |
| 共同交互 | 两端共用 Markdown、公式、划词高亮、分支、编辑和增删审阅。 | 同一套界面随可用空间适配，保留宿主聊天框与原生快捷键。 |

## 先复用什么，还缺什么

- **已有业务逻辑**　[运行时](../../packages/runtime/src/)已有取消、上下文、分支、收束与决策。[模型消息](../../packages/providers/src/messages.mjs)可供自控推理路径复用。GitBrain 负责确定哪些材料相关、哪些原文允许改、何时必须丢弃旧结果。
- **已有界面**　[Board](../../apps/web/src/Board.tsx)、[编辑器](../../apps/web/src/features/document/)与[收束](../../apps/web/src/features/convergence/)具备完整 Web 交互，仍绑定页面和浏览器存储。提取时先让一个节点可挂载，再接画布。把全页样式、快捷键和浮窗限制在组件根容器内。
- **接口缺口**　[core/v1](../../packages/core/src/v1/ports.ts) 已定义文稿、草稿、审阅与检索等契约。现有生成仍请求本机 `/api/assist`。需要注入生成通道、工作区读写和宿主界面能力，避免写死 Web 地址、全局事件或共享存储键。
- **已有摘录桥**　[dshCapture](../../apps/dsh/selection.ts)、[浏览器扩展](../../apps/browser-extension/) 和 [bridge](../../packages/bridge/src/) 只负责可选导入。Obsidian 的编辑器实验保留。以上均不能证明宿主内画布已经实现。

---

# 两个宿主怎样联调

**先对齐一条真实操作。** 负责人提供可挂载的编辑器和测试数据，02、03 分别接宿主。以下接口名是建议，尚未实现。先分别跑通宿主入口与响应，再共同确认接口，不必等完整画布拆包。

## 在 dsh 宿主进程中调用模型

1. Client 入口挂载工作区，向插件的 Host 服务提交工作区、目标节点、基准版本、请求编号和本轮必要材料。Host 校验访问范围，解析已配置的提供方与模型，密钥始终留在宿主侧。
2. 把模型的文本增量、结束、取消或错误映射给共享编辑器。普通生成可以流入节点，归并和吸纳先收齐并验证修改指令，再显示预览。用户修改正文后，旧响应即使晚到也无权写入。
3. 模型调用成功不代表自动继承当前会话、所有工具和持久化。首轮先测清洁的单次推理。后续单独验证已授权会话取材、搜索和工具审批。

## 在 ChatGPT 中分开验证两条生成路径

| 路径 | 操作和验收 |
| --- | --- |
| 宿主生成 | ChatGPT 调用 `open_workspace` 传入首答。组件内由用户发起后续消息，带上问题和定位信息，请 ChatGPT 调用 `stage_proposal` 返回结果。原组件通过 `get_workspace` 重新读版本。检查是否能稳定回到原画布，记录额外对话与确认步骤。 |
| 自控生成 | 组件直接调用 GitBrain 的 MCP 工具，交给自己的服务端模型生成。验证进度、停止、错误恢复、费用与数据授权。不要把一次工具返回当作逐字流。 |
| 两者共有 | 提案和正式写入分开。文稿由 GitBrain 管理，用户在组件内接受后复核目标、原文和版本，重复确认不得重复写入。发送给模型的结果只含必要内容。 |

[官方组件参考](https://developers.openai.com/plugins/reference)列出工具调用、后续消息和展示模式。没有查到能直接接管宿主全部消息、给任意历史回答绑划词事件或把订阅模型当通用推理 API 的公开接口。组件内可自行实现划词和分支。若将来需要原聊天气泡上的划词，再独立评估网页扩展。

## 什么算通过

同一工作区内录下首答、划词、分支、拒绝、再次生成、选择性接受和重开。必须说明谁生成、谁持久化、哪里能撤销。区分宿主实测、受控模拟与仅查过文档的能力。只跑通一次工具调用或静态画布时，报告为部分通过。
