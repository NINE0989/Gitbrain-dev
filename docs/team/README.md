# GitBrain 团队交接

当前集成分支为 `feat/convergence`。逐项决策和复测方法见[划词追问与正文续写更新报告](reports/editor-ui-update.md)及[画布与并排阅读更新报告](reports/canvas-reading-update.md)。

**顺着一句话深入探索，改了主意也能回到原文，写出自己认可的文稿。** Web 画布是交互基准。两个插件方向都以在宿主内完成探索与收束为目标。

![演示文稿的两处高亮分别连接右侧两个可编辑节点](media/canvas.png)

*Web 回归样例。左侧是 PRD，右侧是从不同原句展开的两个节点。*

## 三个人并行做什么

| 任务单 | 主责 | 演示时回答的问题 |
| --- | --- | --- |
| [01　节点排布](layout.md) | 分支对齐、折叠和高度变化 | 上面的节点变长，下面的分支还能找到原句吗？ |
| [02　dsh 与首页](dsh.md) | 主面板、宿主模型、首页排版与推广验证 | 用户留在 dsh 里能完成一轮 PRD 修订吗？ |
| [03　ChatGPT 与编辑器](chatgpt.md) | 应用内插件、交互反馈、图标与推广验证 | 能从对话打开画布，在原处追问、审阅和重开吗？ |

先读[架构与交互约定](architecture.md)与[分支管理与提交规范](workflow.md)。每人交一份[测试报告](testing.md)。02、03 另读[插件开发与架构适配指南](plugins.md)，各附推广建议和实机进度。

## 从同一版开始

从 `origin/codex/m0-foundation` 按功能开分支，提 PR 合回该分支。`c6fcef4` 是早期基线。本手册的增量归并与选择性审阅参照 `feat/convergence` 的 `e64829a`，由负责人集成后同步。当前可先独立验证宿主接口。旧 [PRD](../GitBrain-PRD-v0.3.md) 和 [M0 手册](../M0.md) 供溯源，分工以本页为准。

用 Node.js 24，在根目录执行 `npm ci --ignore-scripts`、`npm run dev`。在本机地址后加 `/#demo`，无需密钥即可编辑、手写收束和导出。[完整启动说明](../../README.md#启动) · [可转发 PDF](../../output/pdf/GitBrain-Team.pdf)
