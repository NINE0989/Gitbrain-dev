# 03　验证 ChatGPT 摘录，打磨编辑反馈

**目标**　把一段 ChatGPT 回答带回 GitBrain，保留来源，用户始终知道哪些内容会被复制。进入编辑器后，划词、等待、收起和重新查看都应有明确反馈。

## 先在真实网页走通一次

当前交付物是 [Manifest V3 浏览器扩展](../../apps/browser-extension/manifest.json)。[通用适配器](../../apps/browser-extension/adapters/generic.ts) 读取选区，[弹窗](../../apps/browser-extension/popup.ts) 预览后复制。已有构建和导入测试，ChatGPT 实机兼容性待确认。官方 ChatGPT 应用或 MCP 可列为后续研究方向。

1. 运行 `npm run build -w @gitbrain/browser-extension`。在 Chrome 或 Edge 开发者模式加载 `apps/browser-extension/dist`，用非敏感对话测试。在回答中划词，点击扩展图标，核对选文、标题和来源后复制。
2. 在 Web 首页和已有画布分别粘贴。确认后检查新话题或新节点、来源链接及可编辑性。取消应不改正文。核对地址已移除查询和片段，注意会话路径本身也可能敏感。
3. 覆盖跨段、代码、公式、空选区、输入框、页面切换和剪贴板受限。当前传递纯文本，记录格式损失。按实测决定是否增加站点适配。保留普通网页回归，不读取整页会话或登录凭据。

> 与 02 复用 [摘录协议](../../packages/bridge/src/index.ts) 和 [接收界面](../../apps/web/src/features/bridge/PasteBridge.tsx)。扩展已请求 `activeTab` 和 `scripting`。用同一段含公式的选文验证两端，记录需额外授权的操作。

## 同时负责图标与节点内反馈

先梳理 [icons.tsx](../../apps/web/src/icons.tsx) 中品牌、分支、展开、收束、设置等图标的含义和尺寸，与 02 对齐首页所需图标。沿用低对比灰阶分区和浅黄高亮，保留按钮名称、键盘焦点与可读的悬停状态。

重点检查 [Assistant.tsx](../../apps/web/src/features/document/Assistant.tsx) 和 [Writer.tsx](../../apps/web/src/features/document/Writer.tsx)。划词后不抢正文焦点，等待、生成、失败和重试可辨认。收起浮窗仍保留高亮和后台追问。减少动态效果时也有文字反馈。节点几何与视野交给 01。

## 推广验证与交付

以“选中例题中的条件，保留来源并整理成笔记”为演示。比较普通复制和扩展的步骤、来源保留与格式损失。判断是否加选区快捷入口，哪些操作留在 Web。参考 [Vibe Learning 交互](../editor-and-chatgpt.md#vibe-learning-竞品观察)。

交付扩展验证与修复、图标和关键状态前后对照、[个人测试报告](testing.md)。另附一页推广建议，比较小范围试装与商店分发，写清目标社群、权限说明、首次成功导入和再次使用如何衡量。注明实测与假设，本轮不对外发布。
