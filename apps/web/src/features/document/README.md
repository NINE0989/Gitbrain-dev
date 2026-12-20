# Web 编辑器

收束、智能辅助和外部摘录分别在同级目录 `convergence`、`intelligence` 和 `bridge` 中。跨宿主契约与分层可查阅[技术交接](../../../../../docs/convergence.md)。

本轮交互约定见 [编辑器与对话入口](../../../../../docs/editor-and-chatgpt.md)。文稿直接可写，常驻右侧审阅区已移除。

- Board.tsx 管理缩放、拖动、布局和父子引用。节点宽度来自默认值或用户设置，高度由浏览器自然排版决定。ResizeObserver 将未缩放的实际高度用于连线、分支排列和全览。母节点和子节点共用 main.tsx 的 NodeEditor。节点分别持有编辑器和生成任务，浮窗与工具栏通过 Portal 脱离画布变换。展开节点时以当前分支的问答快照初始化独立的首个版本，保留父节点分支和高亮。Outline.tsx 通过 ProseMirror 装饰隐藏章节正文，收起节点不卸载编辑器。Board.tsx 通过来源高亮测量连线位置，按节点记录可恢复的删除状态。
- Manuscript.tsx 管理选区工具。选区使用 ProseMirror 位置，不能直接充当 core/v1 的段落字符偏移。
- Panels.tsx 提供分支和版本历史。branches.ts 管理节点内按选区独立的异步任务，持久化已完成的分支，随编辑映射高亮位置。Answer.tsx 以只读 Markdown 呈现答复。Assistant.tsx 使用 Anchor.ts 定位浮窗，context.ts 在发送时读取当前编辑器。messages.mjs 在本机服务中筛选上下文。换选区或改指令后，旧响应不得覆盖当前输入。
- LiveMarkdown.ts 负责光标处的 Markdown 语法标记和 KaTeX 公式显示。mathSelection.ts 在公式渲染结果与源码之间映射拖选边界。QuotePreview.tsx 呈现选区样式。markdown.ts 在解析和导出时保护公式，只有生成内容会修复连续编号。
- Topics.tsx 位于 src 下，管理首页和各话题路由。Writer.tsx 处理可中断的文末流式写入。runtime 的 generation.ts 负责任务隔离和流读取，relevance.ts 负责编排当前话题的上下文。
- workspace.ts 负责从旧版本还原正文，将旧标签页的改稿转为摘录，并按节点记录草稿和本机恢复副本。
- main.tsx 和 store.ts 管理草稿、版本和整份文稿的并发检查。正式迁移到 ReviewPort 时需先映射段 ID 和文内偏移，参照 [联调测试](../../../../../tests/m0/handoff.test.ts)。
