# GitBrain Team · Codex 本地插件

Windows x64 · 0.24.3 · 支持首页更新与旧版文稿导入。需要 Git、可使用本地插件和 MCP Apps 的 Codex 桌面端，以及本仓库读取权限。

## 每台电脑只添加一次

在使用桌面端同一配置的终端里执行下面的命令。已经添加过 gitbrain-team 的组员跳过这一步。

~~~powershell
codex plugin marketplace add https://github.com/NINE0989/Gitbrain-dev.git --ref codex/gitbrain-marketplace
~~~

重新启动桌面端，打开插件目录，选择 **GitBrain Team → GitBrain**。核对开发者、版本和本地文件权限后安装。新建本地对话，发送「请使用 gitbrain24 的 open_home 打开 GitBrain 首页」。

## 在 GitBrain 首页更新

1. 在本地对话中打开 GitBrain 首页，点击顶部「检查更新」。窗口会显示本机版本、团队最新版本和更新说明。检查使用 Git 读取发行分支，不会发送文稿。
2. 有新版时先保存其他画布，点击「确认更新」。取消不会安装。确认仅在当前首页生效，五分钟后请重新检查。
3. 等待「更新已安装」，然后在新对话打开 GitBrain。旧卡片可能继续显示旧界面。若连接中断，重新打开首页检查已安装版本即可，无需先卸载。

0.24.2 及更早版本需要先执行一次下方的市场升级命令，才能看到首页入口。请确保 Git 和 Codex 可用，并已登录有仓库权限的 Git 账号。

## 管理插件

- 在 GitBrain 右侧的「…」中打开「设置」，选择右上角「卸载」。保留市场可再次安装。停用只会停止加载。
- 若客户端未提供对应按钮或仍使用缓存，可按需使用下列命令，完成后重开桌面端。无需重复添加市场。

~~~powershell
# 安装
codex plugin add gitbrain@gitbrain-team

# 更新市场并应用新版
codex plugin marketplace upgrade gitbrain-team

# 卸载插件，保留市场
codex plugin remove gitbrain@gitbrain-team
~~~

0.24.2 修复 Windows 下插件运行时占用缓存目录导致的卸载失败。若升级前的旧进程仍在运行，请先保存编辑，完全退出并重新打开 Codex，再重试。无需删除缓存或文稿。

## 迁移 v23 文稿

在新版首页点击「旧版文稿 → 选择 v23 数据库」，选择自己可信的 GitBrain-Local/data/codex.sqlite，确认后点击导入列表中的标题。建议先保存旧版编辑并备份旧库。取消不会导入。以后在新首页打开「旧版文稿」即可找回。

- 仅复制本机默认 codex 项目的文稿、分支、决策、历史、草稿及已完成的附件。数据库按文稿 ID 去重，即使原件后来修改也不会覆盖已导入的副本。同名不同 ID 会保留两份。
- 不复制会话、待起稿任务、未完成上传或已导出的独立文件。原库继续保留，两个版本后续修改互不联动。
- 新版文稿在 %LOCALAPPDATA%\GitBrainTeam\documents。卸载插件会保留文稿和下载的运行时。迁移不需要向模型发送数据库或路径。

## 运行方式与边界

- 插件通过 PowerShell 启动本地 stdio 服务。优先使用匹配官方 SHA-256 的 Node.js 24.22.0 Windows x64。缺少时从 nodejs.org 下载对应 ZIP，校验压缩包与可执行文件后放入用户目录的 GitBrainTeam/runtime。不会修改系统 PATH 或执行策略。首次下载需要联网，若策略禁止运行脚本或下载，请联系团队管理员。
- 内容保存在本机。起稿、追问和收束等操作会向当前 AI 会话提供相关文字，确认前请检查内容。使用 AI 仍需相应账户权限。没有额外公网 MCP 服务。
- 本分支为独立插件发行目录。安装前可审阅 plugins/gitbrain/start.ps1、.mcp.json 和第三方声明。未在公共插件目录上架。
