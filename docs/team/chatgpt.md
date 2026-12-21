# 03　在 ChatGPT 内打开画布，打磨编辑反馈

**目标**　用户在 ChatGPT 对话中调用 GitBrain，从内联入口展开全屏画布，编辑首答、划词、展开分支并审阅修改。使用官方插件与 MCP Apps UI，浏览器摘录扩展仅保留为独立工具。

## 先用一个例题验证

1. **确认测试资格。** 按[账号和工作区要求](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)核实测试账号权限。官方帮助列出 ChatGPT 网页版 Business、Enterprise 和 Edu 的自定义 MCP 支持，需确认工作区授权。按[联调指南](https://developers.openai.com/plugins/deploy/connect-chatgpt)使用受控 HTTPS 端点或 Secure MCP Tunnel。无权限时先用 Inspector 验证工具，另用测试宿主验证 UI，实机项标为「受阻」。
2. **让画布出现在会话里。** 从 `@GitBrain` 发起「用画布解 x² = x，条件 x > 0」。让 ChatGPT 把题目和解答作为工具参数交给工作区，返回内联入口，点击请求[全屏](https://developers.openai.com/plugins/build/chatgpt-ui)。优先测输入法、选区、公式、手势和保留的聊天输入框。全屏不可用时记录内联可用范围。
3. **验证第二轮结果能否回到原画布。** 在组件内划选条件，追问「改成 x ≥ 0 呢」。优先测由 ChatGPT 继续回答并调用工具回送提案。记录是否新开组件、原组件怎样刷新、能否定位到原节点。如需服务端另调模型，单独标记费用、延迟和数据流。两条路径见[插件指南](plugins.md)。
4. **核对写入边界。** 分支应给出 0 和 1。拒绝后原题保持 x > 0，确认后仅修改选定文稿。测试重开、重复确认、切换会话和过期结果。不得依赖读取聊天页 DOM、任意历史或后台调用订阅模型。

## 同时负责图标与节点内反馈

先梳理 [icons.tsx](../../apps/web/src/icons.tsx) 中品牌、分支、展开、收束、设置等图标的含义和尺寸，与 02 对齐首页所需图标。沿用低对比灰阶分区和浅黄高亮，保留按钮名称、键盘焦点与可读的悬停状态。

重点检查 [Assistant.tsx](../../apps/web/src/features/document/Assistant.tsx) 和 [Writer.tsx](../../apps/web/src/features/document/Writer.tsx)。划词后不抢正文焦点，等待、生成、失败和重试可辨认。收起浮窗仍保留高亮和后台追问。减少动态效果时也有文字反馈。节点排布由 01 负责。

## 推广验证与交付

用 [feat/chatgpt-plugin 和 feat/editor-ui](workflow.md) 分开提交。交付最小工具服务与 UI、可复现实测或阻塞证据、图标与关键状态对照及[个人报告](testing.md)。对学习小组说明内测与公开分发的条件，记录从调用到首次分支、采纳和重新打开的成功率。仅评估分发，不发布。
