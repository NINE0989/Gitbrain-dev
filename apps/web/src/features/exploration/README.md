# B　探索与画布

> 以下为 M0 预留目录。当前布局在 [Board.tsx](../../Board.tsx)，本轮排布任务见[任务 01](../../../../../docs/team/layout.md)。

这里放画布、分支列表和选材预览。上下文遍历与断线规则放入 packages/core/src/v1/exploration.ts 或同目录的独立纯函数文件。先实现 ExplorationPort，使用 prdCase 的 A、B 作为两个来源。

直接摘句优先，沿其他路径遇到同一节点不得扩大摘句范围。断线只影响后续取材，空白重问清空材料与决定。布局不参与请求。交付 ContextSnapshot 给 A 和 D。

联调样例见 [context.test.ts](../../../../../tests/m0/context.test.ts)。
