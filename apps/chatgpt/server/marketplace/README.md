# GitBrain Team 插件构建与验证

[市场和用户安装说明](https://github.com/NINE0989/Gitbrain-dev/tree/codex/gitbrain-marketplace)

在 apps/chatgpt/server 中使用已安装项目依赖的开发环境构建。输出目录请使用空目录或专用市场工作树，构建会覆盖同名发行文件，不负责推送。每次发布递增版本，避免复用内联资源缓存。

~~~powershell
node --test *.test.mjs
node marketplace/build.mjs "$env:TEMP/gitbrain-market-0.24.3" 0.24.3
~~~

## 在独立 PowerShell 窗口验证已发布的版本

从同一目录开始。脚本调用真实 Codex app-server，移除子进程 PATH 中的 Node，验证运行时引导。测试目录含文稿访问凭据和独立配置，请勿提交。测试结束关闭此窗口以恢复常规环境。

~~~powershell
$verify = (Resolve-Path marketplace/verify.mjs).Path
$env:GB_CLI = (Get-Command codex).Source
$qa = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
Set-Location $qa.FullName
$env:CODEX_HOME = (New-Item -ItemType Directory isolated).FullName
$env:LOCALAPPDATA = (New-Item -ItemType Directory profile).FullName
codex plugin marketplace add https://github.com/NINE0989/Gitbrain-dev.git --ref codex/gitbrain-marketplace
$catalog = Join-Path $env:CODEX_HOME '.tmp/marketplaces/gitbrain-team/.agents/plugins/marketplace.json'
node $verify install 0.24.3 $catalog
node $verify write 0.24.3
node $verify remove
node $verify absent
node $verify install 0.24.3 $catalog
node $verify read 0.24.3
node $verify remove
node $verify absent
~~~

每步检查退出码。跨版本验证时，在 write 后、首次 remove 前发布下一版本，执行 `codex plugin marketplace upgrade gitbrain-team`，再用新版号运行 catalog 和 read，后续步骤也改用新版号。确认资源 URI 更新、文稿仍可读取。桌面端另用新会话打开示例，核对画布、连线和编辑器渲染。

## 0.24.3 导入和目录回归

- 在上面的隔离配置运行 node $verify catalog 核对插件名称、状态和版本。已安装旧版时运行 node $verify upgrade，然后直接检查 catalog 与 read。若自动刷新与手动更新同时进行，先核对版本再重试。市场更新需要 Git，工具读取测试会移除 PATH 中的 Node。
- 在 server 目录运行 `node marketplace/check-copy.mjs <v23数据库路径>`，只读创建临时快照，重复导入，逐份重开对比正文与附件，退出时清理测试库。
- 在 server 目录运行 `node marketplace/ui-check.mjs <发行包workspace.html路径>`。使用本机 Edge 测试打包页面，模拟 MCP 宿主及文件选择，文稿使用临时 SQLite。

## Windows 运行中卸载

隔离配置安装后执行 `node $verify remove-live 0.24.3`，再单独执行 `node $verify absent`。前者会先调用插件并在同一 app-server 里卸载，后者从新进程验证服务消失。仅在独立测试配置执行。分开运行 read 和 remove 可能错过工作目录占用问题。

启动器须同时切换 PowerShell 位置和 Windows 进程工作目录。插件启动后，缓存目录可以被移动，后续资源按脚本绝对路径加载。对于已在运行的旧版，升级后可能仍需完全退出并重开客户端。

## 核对插件列表刷新和市场升级

在独立配置中，用已安装的版本运行 `node $verify refresh <旧版本>`。这只调用 plugin/list 并开启 forceRefetch。另用 `node $verify upgrade` 触发 marketplace/upgrade，或在相同配置下运行 `codex plugin marketplace upgrade gitbrain-team`。更新后核对 `node $verify catalog <新版本>` 和 `node $verify read <新版本>`。请在升级前先用 write 建立测试文稿。

0.24.3 发行版增加第三条更新提示，用 `node $verify prompts <新版本> $catalog` 检查详情接口。提示需要在有命令执行权限的本地会话发送。界面是否展示快捷提示取决于客户端。清单无法指定插件列表刷新按钮的行为。

## 首页更新发布

发版前编辑 marketplace/notes.json，按用户可见的变化填写 1 至 12 条说明，每条不超过 300 个字符。构建时 release.json 与插件清单共用版本号，一起提交到市场发布分支。检查操作只读取固定仓库和分支。新版仅对稳定版本提供安装确认，五分钟内有效。安装通过 codex plugin marketplace upgrade gitbrain-team 完成，并读回本机版本。

marketplace/update-ui.mjs 需在独立测试目录运行，使用 isolated 和 profile 子目录。仅限测试进程的 Git insteadOf 将团队仓库指向同目录 remote.git。先安装候选版，再推进本地测试远端到正式版。用候选版号测试取消和安装，用正式版号验证最新状态。不要向团队分支推送测试版本。
