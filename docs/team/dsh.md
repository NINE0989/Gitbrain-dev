# 02　在 dsh 里运行 GitBrain，打磨首页

**目标**　用户从 dsh 打开 GitBrain 工作区，沿用宿主配置的模型生成可编辑节点，在原地追问、展开分支、归并和保存。全程无需另开 GitBrain Web、复制选文或再填一次密钥。

## 先验证三个关键点

1. **主面板能否装载。** 记录 CLI 和各子包版本。先让插件包被发现，按 [客户端模块](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/modules/README.md) 声明 `dsh.client`。在根作用域的 `main` 注册独立键 `gitbrain`，用 `ctx.layout.selectPanel('gitbrain')` 打开。调用 `selectPanel(null)` 返回原会话。先挂一个可编辑节点，检查焦点、缩放和 CSS 是否影响聊天页。
2. **能否复用宿主推理。** 在 Host 侧注册插件自己的 [Remote 服务](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/api/gateway/README.md)，用 [ctx.llm.stream](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/llm/llm/README.md) 验证一次真实首答与停止。核实当前模型如何解析、凭据缺失如何提示、取消能否传到提供方。只传任务所需材料，不启动带文件或命令工具的默认编码循环。
3. **能否在宿主内完成一次修改。** 在画布写试用条款，划选「七天」追问计时规则，展开子节点。归并时先拒绝，再接受一处修改。核对无障碍章节未变，切回聊天再重新进入，能读到同一份草稿。切换项目时不得串稿，迟到结果不能改写其他节点。

> 本机已核对 CLI 0.1.5-rc.1、布局和模型包 0.1.5-rc.2 的声明及文档。第三方包加载、模型路由、实际流和恢复均待联调。可对照团队[笔记版](https://github.com/NINE0989/Gitbrain-dev/tree/aff16cdcd4a45f6038a3a572bf391dee14219448)与[画布版](https://github.com/NINE0989/Gitbrain-dev/tree/a2167cd9d0176a7b67ba59e1ac60d21c4a06c131)的宿主实现。

## 同时负责首页与首屏过渡

页面在 [Topics.tsx](../../apps/web/src/Topics.tsx)、[style.css](../../apps/web/src/style.css) 和 [display.css](../../apps/web/src/display.css)。优先改 `.home` 下的样式。保持居中无边框输入，梳理提示、最近话题和设置的层次。光标避开占位文字，输入后引导淡出，提交后及时出现等待反馈。

在桌面、390 px 窄屏和大字号下检查中文输入法、Enter 提交、Shift + Enter 换行、空输入和失败重试。减少动态效果时也应看得清状态。与 03 共用图标，首页过渡结束后的节点内反馈交给 03。

## 推广验证与交付

交付可复现的安装与卸载步骤、插件源码、宿主内演示、首页前后对照和[个人报告](testing.md)。用 [feat/dsh-plugin 与 feat/homepage-ui](workflow.md) 分开提交。面向已有 dsh 的项目小组，说明如何从插件入口完成首次 PRD 修订，记录安装成本、首答耗时和重新打开成功率。卡点附最小复现，不以摘录或模拟回调代替实机验收。
