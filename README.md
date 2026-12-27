# GitBrain Team · Codex 本地插件

Windows x64，适用于有本仓库访问权限、允许使用本地插件的团队成员。插件标识为 `gitbrain@gitbrain-team`，工具服务名为 `gitbrain24`。不需要下载主项目，也不需要 npm 或手工配置 MCP 服务。

## 首次安装

在 Windows 终端使用与桌面端相同的 Codex 配置。需要 Git、支持 plugin 子命令的 Codex，以及访问 GitHub 的权限。

```powershell
codex plugin marketplace add https://github.com/NINE0989/Gitbrain-dev.git --ref codex/gitbrain-marketplace
```

重启桌面端，在插件目录选择 GitBrain Team，安装 GitBrain。也可用命令安装。

```powershell
codex plugin add gitbrain@gitbrain-team
```

新建本地对话，发送「请使用 gitbrain24 的 open_home 打开 GitBrain 首页」。若已有旧版手工注册的 gitbrain 服务，请明确指定 gitbrain24。需要支持 MCP Apps 的客户端才能看到内联画布。若出现工具许可提示，请先核实来源。

## 更新和卸载

```powershell
codex plugin marketplace upgrade gitbrain-team
codex plugin add gitbrain@gitbrain-team
```

卸载插件以及可选的移除市场命令如下。

```powershell
codex plugin remove gitbrain@gitbrain-team
codex plugin marketplace remove gitbrain-team
```

更新或卸载后重开桌面端。插件文稿、附件和导出保留在 `%LOCALAPPDATA%\GitBrainTeam\documents`，独立于 v23 手动安装的数据目录，暂不自动迁移。卸载不会删除文稿或运行时。不要在运行期间移动数据库。测试环境请单独设置 LOCALAPPDATA。

## 运行方式与边界

- 插件通过 PowerShell 启动本地 stdio 服务。优先使用匹配官方 SHA-256 的 Node.js 24.22.0 Windows x64。缺少时从 nodejs.org 下载对应 ZIP，校验压缩包与可执行文件后放入用户目录的 GitBrainTeam/runtime。不会修改系统 PATH 或执行策略。首次下载需要联网，若策略禁止运行脚本或下载，请联系团队管理员。
- 内容保存在本机。起稿、追问和收束等操作会向当前 AI 会话提供相关文字，确认前请检查内容。使用 AI 仍需相应账户权限。没有额外公网 MCP 服务。
- 本分支为独立插件发行目录。安装前可审阅 plugins/gitbrain/start.ps1、.mcp.json 和第三方声明。未在公共插件目录上架。

