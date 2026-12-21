# GitBrain 的 dsh 插件

目标是在 dsh 主面板运行 GitBrain 画布，用宿主的模型服务完成首答、追问与收束。请从[任务 02](../../docs/team/dsh.md)和[插件指南](../../docs/team/plugins.md)开始。

当前仅 [selection.ts](selection.ts) 提供可选的摘录适配。客户端主面板、Host 服务、模型流与项目存储均待实现。宿主声明与 RPC 留在本目录，共享界面和业务规则由独立 Web 与插件共用。
