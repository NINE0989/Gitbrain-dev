# GitBrain for Obsidian · 0.1.0

桌面验证版，实测 macOS 上的 Obsidian 1.16.2。包含原生 Markdown 编辑器、白板增强与内部链接工作流。保留原有「复制摘录到 GitBrain」及「审阅选区改稿」命令。

[三分钟演示与产品设计](../../docs/team/obsidian.md) · [技术报告](../../docs/team/reports/obsidian.md) · [实机图解](../../docs/team/media/obsidian/index.html)

## 用体验库

1. 解压完整体验包。在 Obsidian 选择「打开本地仓库」，选中 **GitBrain 体验库** 文件夹。macOS 也可双击同级的「打开 GitBrain 体验库.command」，使用单独的应用配置。启动脚本仅用于本机体验。
2. 核对来源，信任此体验库并启用插件。若自动弹出「第三方插件」设置，确认 GitBrain 已启用后关闭设置窗口。核心插件须启用白板与反向链接。
3. 打开《两杯之间》，切到编辑视图，拖选「生命的精华」，点击「追问」。接下来跟着库内《如何体验》操作。看不到浮条时，可在命令面板搜索 GitBrain 的「追问选文」。白板卡片要先双击进入编辑状态。
4. 从左侧分支图标打开追问记录。插件设置提供清空记录的二次确认。重置样例时将压缩包解到新目录，保留旧笔记。

只安装插件时，把插件包内的 `gitbrain` 文件夹放到**测试库**的 `.obsidian/plugins/` 下。确认 `gitbrain/` 直接包含 main.js、manifest.json、styles.css，再重启或重载插件列表并启用。移除前保存重要问答。停用插件会撤掉增强界面，已经写入的文件仍然存在。

## 模型与隐私

- 默认离线，划词匹配预写问答。离线收束摘录每张卡片的首段，示例主题附预写比较。也可直接手动整理。无模型时不能自由提问。
- 在「设置 → GitBrain」填完整的 Chat Completions 兼容接口、模型名和自己的 API Key，点击「本次使用此模型」，关闭设置窗口。例如本机服务可填 `http://127.0.0.1:8080/v1/chat/completions`。服务需另行运行，模型权重和账号不随包提供。远程要求 HTTPS 和密钥，本机可免密钥。此版只读非流式返回的 choices[0].message.content。
- 问答默认发送所选文字与问题。在笔记或卡片选中短语后，可勾选「附上原段」，发送前展开核对。以空行分段，超过 1800 字、跨段或与选文相同时不提供此项。行内回答再追问只发选文。收束发送所选卡片完整正文、标题和要求。请留意笔记属性、链接、服务条款及费用。
- 选文最多 600 字，问题最多 1000 字，材料最多 32000 字。等待上限 60 秒。关闭生成窗口会取消客户端请求，不保证服务端停止计费。失败可重试或切回离线。密钥和地址不写入插件数据，重启后重新配置。
- 记录在当前库的 `.obsidian/plugins/gitbrain/data.json`。白板边包含原句与相邻片段，卡片、笔记和记录可能含敏感信息。分享库之前先检查内容。导出给团队应使用干净样例。

## 开发复现

使用 Node.js 24 或以上版本，在仓库根目录执行。已有依赖可跳过 npm ci。最后一行输出到尚不存在的目录，防止改动旧库。

```sh
npm ci
npm run check
node --test tests/obsidian/*.test.ts
node apps/obsidian/package-demo.mjs "apps/obsidian/dist/GitBrain 体验库"
```

单独构建用 `npm run build -w @gitbrain/obsidian`。文件在 apps/obsidian/dist，使用宿主提供的 obsidian、CodeMirror 和桌面 Node 模块。白板实时能力依赖内部接口，建议在目标版本重新运行技术报告中的验收步骤。
