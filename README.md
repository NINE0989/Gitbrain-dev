# GitBrain · 把聊天里的新决定记下来

[直接试一次](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/3ca3e0ef99787b905fc012b5ca8666fc5995f2cc/preview/first-try.html) · [安装 dsh 笔记版](dsh-adapter/README.md) · [试试对话画布](https://github.com/NINE0989/Gitbrain-dev/tree/codex/conversation-canvas) · [小组研究与功能稿](https://github.com/NINE0989/Gitbrain-dev/tree/codex/product-discovery)

昨天想做网站，今天决定先试插件。原来的话还在聊天里，笔记里要留下哪一句？用虚构例子试试「用这句更新笔记」，保存后可以查看出处或撤销。示例没有连接模型，刷新会重置。预览服务打不开时下载 [单文件](preview/first-try.html) 双击打开。

[![跟着一次讨论更新笔记](preview/first-look.png)](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/3ca3e0ef99787b905fc012b5ca8666fc5995f2cc/preview/first-try.html)

这是个人试验分支 codex/notebook-prototype。真实 dsh 插件从回答和选中文字开始。右上 × 关闭。0.7.1 按对话自动保存到 D:/GitBrain/Notebook，在「保存与恢复 → 工作区目录」可更改。手动保留的本机副本可在其他对话打开。插件不会自动发送。可对照 [上一版 20 秒过程录像](preview/gitbrain-dsh.webm) 查看真实宿主内的两条示例消息。录像使用 0.5.0，0.6.0 收起了底栏，常用操作在正文与右上角的更多菜单里。

## 早期独立网页的走查路径

下表保留 [独立试验页](index.html) 的功能对照，供设计复盘。它含有模拟场景，和上面的插件分开使用。范围依据 [PRD](https://github.com/NINE0989/Gitbrain-dev/blob/2cb1f98f51d3185ed302d16958bfd7acb1a44ca9/research/04-prd.md)。

| 研究范围 | 试用入口与观察点 |
|---|---|
| F01–03、F15 · P01–03、15、21–24、46 | 笔记库可创建、查找与还原。标题可改。笔记选项里查看保存状态。用「示例会话」模拟草稿冲突、身份过期及离线场景，观察本机标题与新版公式是否保留。 |
| F04–06 · P04–06、25–29、44–45 | 选正文中的词，展开解释，决定是否附带所在段。点问题切换追问对象。输入框上方检查本次上下文。问题记录只读回看，另点追问才切换。 |
| F07–10 · P07–10、30–39 | 摘取、勾选与手改是三个决定。两句条件不同，可在范围菜单处理分歧。演示情境能单独重现撤料、目标已删、断流、丢回执等情况。 |
| F11–12 · P11–12、40–42 | 点版本号回看与恢复，确认 v4 后恢复 v1 会形成 v5。正文菜单可复制、下载 TXT 或带回对话。历史问答说明写作过程，不能证明观点正确。 |
| F13–14、F20 · P13–14、20、43 | 从「示例会话」进入条件变化例题，比较试算、另设和正式替换。只复核明确建立关联的段落。 |
| F16–18 · P16–18 | 点分支数查看图谱。私有包从笔记选项保存，笔记库新建菜单可导入副本。宿主权限流程在独立页模拟，真实 Web 接入范围见上。 |
| F19 · P19 | 输入框上方选择从空白再问，检查待发送范围。按需带上几句，或主动回到原路径。 |

浏览器示例的生成、账户、同步和异常回执采用本地模拟。图解只针对本例，分数固定为 8、4、0，参数只改变试算。正式模型、多人协作、跨端持久化与生产授权有待后续验证。表格提供走查路径，不表示所有研究中的可选变体均已实现。

## 复现构建与检查

使用 Node 24。以下命令在分支根目录运行。前四项仅依赖 Node 内置模块。

```sh
node build.mjs
node build.mjs --check
node dsh-adapter/build.mjs
node dsh-adapter/build.mjs --check
node checks/flows.mjs
```

最后一项使用 Playwright 与本机 Chrome。若依赖已存在于其他位置，可将环境变量 `PLAYWRIGHT_MODULE` 指向对应模块。脚本用独立浏览器上下文检查四种尺寸的追问隔离、跨支取材、暂存、手改、写入、来源、恢复和净稿交付。桌面另查目标缺失、材料变化、回执、条件复核等路径。检查未替代可用性研究。图标授权见 [LICENSE-icons.txt](LICENSE-icons.txt)。
