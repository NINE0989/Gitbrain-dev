# GitBrain 团队交接

体验 Web 版请从 `main` 开始。[启动与配置](../web-guide.md) · [产品演示《两杯之间》](../demo.md) · [划词追问与正文续写更新报告](reports/editor-ui-update.md) · [画布与并排阅读更新报告](reports/canvas-reading-update.md)

**顺着一句话深入探索，改了主意也能回到原文，写出自己认可的文稿。** Web 画布是交互基准。三个宿主的插件独立维护，安装与实机验证以各自分支为准。

![演示文稿的两处高亮分别连接右侧两个可编辑节点](media/canvas.png)

*Web 回归样例。左侧是 PRD，右侧是从不同原句展开的两个节点。*

## 当前版本与协作

| 用途 | 位置 |
| --- | --- |
| Web 稳定版 | `main`，包含 Foundation 的画布、编辑器、收束和知识图谱 |
| Web 功能验收 | `codex/m0-foundation` 作为集成分支，`feat/convergence` 用于产品交互与收束开发 |
| 宿主验证 | [dsh](https://github.com/NINE0989/Gitbrain-dev/blob/feat/dsh-plugin/apps/dsh/README.md) · [ChatGPT / Codex](https://github.com/NINE0989/Gitbrain-dev/blob/feat/chatgpt-plugin/apps/chatgpt/README.md) · [Obsidian](https://github.com/NINE0989/Gitbrain-dev/blob/feat/obsidian-plugin/apps/obsidian/README.md) |

开始开发前先读[架构与交互约定](architecture.md)与[分支管理与提交规范](workflow.md)。涉及宿主的同学另读[插件开发与架构适配指南](plugins.md)，按[测试报告模板](testing.md)记录实机结果。

## 首轮任务与验收问题

| 任务单 | 主责 | 演示时回答的问题 |
| --- | --- | --- |
| [01　节点排布](layout.md) | 分支对齐、折叠和高度变化 | 上面的节点变长，下面的分支还能找到原句吗？ |
| [02　dsh 与首页](dsh.md) | 主面板、宿主模型、首页排版与推广验证 | 用户留在 dsh 里能完成一轮 PRD 修订吗？ |
| [03　ChatGPT 与编辑器](chatgpt.md) | 应用内插件、交互反馈、图标与推广验证 | 能从对话打开画布，在原处追问、审阅和重开吗？ |
| [Obsidian 桌面验证](https://github.com/NINE0989/Gitbrain-dev/blob/feat/obsidian-plugin/docs/team/reports/obsidian.md) | cxy5721 兼任，验证 Markdown、白板和内部链接 | 在 Vault 内能否从一段笔记进入白板，再找到原文？ |

[PRD v0.3](../GitBrain-PRD-v0.3.md)、[M0 手册](../M0.md) 和[首轮分工 PDF](../../output/pdf/GitBrain-Team.pdf) 记录早期方案。当前分支和安装入口见上表。
