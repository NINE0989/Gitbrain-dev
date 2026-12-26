# GitBrain 在 ChatGPT 内的画布原型

对照 [03 任务书](../../docs/team/chatgpt.md) 和 [插件指南](../../docs/team/plugins.md)。已在 Edge 的 ChatGPT Plus 网页端跑通一次真实划词追问和审阅流程，详见[测试报告](REPORT.md)。临时隧道已关闭。请勿将日常开发服务直接暴露到公网。

## Codex 桌面内联画布（v19）

- 合成新节点：点「收束」，再选至少一个来源。「合成新节点」会把发起节点和所选内容交给 AI。预览中可修改标题和正文，点「接受并新建」才生成独立子节点。来源不变。原有「收束」仍写回发起节点。
- 手写：点节点下方「手写」编辑当前正文。进入多选后点「手写」可从空白文稿开始独立整理所选材料。无需调用模型。接受前请勿重载，未提交的输入只保留在当前卡片。已有提案时先处理提案。
- 决策：在收束浮条点「决策记录」，或在审阅区点「记为决策」。填写决定和理由，确认后仅更新本地决策历史。单节点记录关联该节点，多选记录标为整个话题。侧栏可查阅、修订、撤回和查看历史。撤回保留旧版。系统不会自动将决策发送给模型。

- 点击「分支」查看探索地图、当前路径和分层目录。点击地图或搜索结果定位节点。拖动侧栏左边缘或聚焦后按左右方向键调宽，宿主允许本地存储时记住宽度。
- 点目标节点底部「收束」，再点击画布上的来源节点或标题旁的勾选按钮。底部浮条列出目标和来源，可移除来源、补充要求，Esc 退出。节点标题栏「归并」将本节点整理到上一级，「吸纳」选择当前节点的全部后代。
- 确认后发送原题、目标正文和来源给 AI，并使已有待处理提案过期。每次最多 100 个来源，正文总长不超过 32000 个 UTF-16 代码单元。等待时可取消接收，宿主模型可能继续生成，迟到结果不能覆盖文稿。
- 在目标节点点击 ＋ 或 − 切换单段改动，或直接编辑建议文本。可跳转到改动、预览排版、暂时收起并重新打开。接受仅写入当前启用的内容，保留来源。拒绝保留原文。未确认的局部编辑只存在于当前页面，重载时恢复模型原始提案。

- 点击标题旁箭头折叠或展开章节，保留子标题。正文超过 480 像素时可以在节点内滚动或点「展开全文」。折叠和展开只影响当前视图。
- 长公式会缩放并尝试在可断行处换行，无法拆开的表达式仍可横向滚动。代码围栏标注常用语言时支持语法高亮，点击「复制」提取代码原文。宿主拒绝写入剪贴板时可按 Ctrl+C 复制选中的原文。
- 修改建议按文档块对齐。简单文本细化到字符，公式和代码块整体对比。点击采纳前请核对完整选区。构建需要在 server 目录安装包含开发依赖的锁定版本，运行预构建组件不需要单独安装 lowlight 和 diff。

- 从首页起稿后可点左上角的首页图标返回。直接调用 open_workspace 时没有首页会话，左上角显示分支图标。
- 左键拖动空白处或中键拖动任意位置平移。拖节点标题移动，拖右侧边缘调宽，双击边缘恢复默认宽度。左下「自动排布」清除手动位置，保留宽度和折叠状态。「标题概览」只改变视图。右侧「全览」缩放至整张图，点击百分比恢复原尺寸。
- 在空白处滚动分档鼠标滚轮，或按 Ctrl 加滚轮，可围绕指针缩放。触控板连续滚动适合平移，节点上的普通滚轮用于阅读。双击空白处全览。点右侧分支图标回到原题。单击画布空白后，Home 回到原题，0 全览，+ 和 - 缩放。移动视野不会改写节点位置。
- 点顶部「分支」或右侧放大镜按标题和正文搜索，点结果定位。悬停引用或分支会高亮连线，点节点左上箭头回到父节点。
- 划选正文，按 Tab 进入浮窗或直接点浮窗输入，Esc 关闭。要追问整段内容，在原题、解答或分支下方的输入框直接提问。Enter 发送，Shift + Enter 换行。确认前请核对选中范围。模型返回后在分支里审阅，题目与关联解答分开采纳。长公式会适当缩小，超过可读宽度后可以横向滚动。
- Codex 接收追问后显示临时节点与等待动画，模型回传后自动展示可审阅的分支。宽视图尽量保留父节点，窄视图优先显示新节点。临时节点不写入文稿。停止轮询后可点刷新取回结果。本地独立预览仍需复制追问文本。
- 构建时读取主项目 canvas.css，限定到工作区内，并复用 Icon 和 nodeLayout。插件的连线、标题概览和浮动工具栏适配保留在 inline-canvas.css 内。保留插件原题、解答和审阅协议。网页端的导出和版本面板尚未移植。

## Codex 首页（v11）

在新对话里说「用 GitBrain 的 open_home 打开首页」。已有题目和完整回答时可直接使用 open_workspace，原工作区入口保持不变。

- 首页移植自成员 02 的 `feat/homepage-ui`（5bc7a69）。home 下的 Filament、sculpture、home.css 保留原版，HomeHandoff、HomeView 与 inline 适配 MCP 沙箱。动效可暂停，设置中可切换明暗主题或请求全屏。
- 在首页输入框填写题目。空白点击「开始起稿」会聚焦输入框并显示「填入示例题」，点它只填入可编辑的问题。确认内容后再点「开始起稿」把输入交给当前对话。组件用 home_action 创建两分钟有效的一次性请求，模型通过 submit_draft 提交首答。组件用 get_home 读取结果并显示多节点画布。取消后拒绝迟到的首答。没有配置第二个模型服务。
- 连续起稿时，在画布保存编辑后点「返回首页」，输入新的题目。每次提交生成独立的请求号，依次写入各自的文稿，之前的稿件保留在「最近话题」。
- 无法生成时模型可调用 fail_draft，页面提示生成失败、信息不足或篇幅过长。两分钟内没有回传则显示超时提示，临时断连会自动重读。点「检查结果」只读状态。点「重新起稿」才重新发送，旧请求随即失效。点「返回修改」可恢复原问题。取消只能阻止旧回复写入，不能保证宿主停止生成。
- 「空白写作」和「看示例画布」无需生成。保存后可点「返回首页」，从最近话题或接着写重开。每张首页单独保存自己的列表，不读取其他聊天。重新调用 open_home 会得到新列表。
- 加号仅支持把 TXT 或 Markdown 读入输入框。语音按钮提供系统听写提示。未接入 Web 的图片、PDF、录音转写和模型设置。
- 运行 `node apps/chatgpt/server/home-edge.mjs` 复测首页。测试宿主使用内存数据库和固定回复，不发送真实模型请求。

## 本地 Codex 接入

使用 Node 24 和已登录的 Codex。下列 PowerShell 命令在仓库根目录运行。已注册同名服务时，只需检查 `codex mcp get gitbrain`，不要重复添加。

~~~powershell
npm.cmd ci --ignore-scripts
npm.cmd ci --prefix apps/chatgpt/server --workspaces=false --ignore-scripts
codex mcp add gitbrain -- (Get-Command node).Source (Resolve-Path apps/chatgpt/server/stdio.mjs).Path
codex mcp get gitbrain
node apps/chatgpt/server/build-widget.mjs
node --test apps/chatgpt/server/*.test.mjs
~~~

新建本地会话，明确要求使用本机 gitbrain 的 open_workspace，传入测试标题、原题和解答。桌面端可在设置的 MCP 服务器列表中重启服务。工具返回「文稿已保存」只确认写入，组件是否显示、可以选区和审阅还需要观察实际界面。旧的远程插件使用不同端点。

如果聊天中没有出现组件，可在安装了 stdio.mjs 的同一目录运行 `node local-view.mjs "桌面聊天实测"`，将标题换成目标文稿的完整标题。使用与 STDIO 相同的数据目录和项目配置。打开终端输出的本机地址即可编辑同名文稿中最近写入的一份，保存会修改原稿。仅限可信本机环境，预览一小时后关闭，也可按 Ctrl+C 提前结束。划词后点「生成追问文本」，核对内容后复制到已接入 GitBrain 的原聊天。该模式不会代发消息。用 `node local-edge.mjs` 在临时库验证流程。

STDIO 由客户端启动，无需隧道或 HTTP 监听。默认数据库为入口同目录下的 data/codex.sqlite，可用 GITBRAIN_DATA_DIR 指定独立目录。此服务供单个本地用户使用。全局注册后多个本机会话可能共用数据库，写入时通过 SQLite 事务复核版本。切换到不含插件代码的分支时，先从仓库根目录运行 `node apps/chatgpt/server/build-widget.mjs`，将 server 下的 stdio.mjs、index.mjs、workspace.mjs、home-store.mjs、local-view.mjs、两份 npm 清单和 dist/workspace-v19.html 按原目录结构复制到固定位置。在该位置安装锁定的服务依赖并将注册路径指向副本。更新源码后重新构建、同步并重启插件。移除注册用 `codex mcp remove gitbrain`，不会删除数据库。

## 在仓库根目录运行 HTTP 演示

需要 Node 24、npm。Edge 用例另需仓库根依赖与本机 Edge。

~~~powershell
npm.cmd ci --ignore-scripts
npm.cmd ci --prefix apps/chatgpt/server --workspaces=false
node --test apps/chatgpt/server/*.test.mjs
node apps/chatgpt/server/edge.mjs
$env:PORT='8791'
node apps/chatgpt/server/index.mjs
~~~

打开 [本机演示](http://127.0.0.1:8791/)，未指定 PORT 时端口为 8787。另开终端可查工具。

~~~powershell
npx.cmd --yes @modelcontextprotocol/inspector@2.13.0 --cli http://127.0.0.1:8791/mcp --transport http --method tools/list
~~~

1. 点击「@GitBrain 打开例题」并展开全屏。在原题尾部准确选中「x > 0」，输入「改成 x ≥ 0 呢」，发送追问。测试宿主只为该例题提供固定回复。
2. 检查分支得到 0 和 1，拒绝后原条件不变。再发一次并选择「采纳修改」。原题变为 x ≥ 0，原解答仍为 1。模型返回 linkedAnswer 时，画布展示原解答与建议解答。选择「采用新解答」后解答变为 0 和 1，选择「保留原解答」只保留题目修改。已确认写入可通过手动改回并保存纠正，尚无版本回滚按钮。

v4 画布支持分步审阅。若模型未附带建议、已保留原解答或自行编辑并保存了题目，可点「重新生成解答」。此操作将当前题目和完整解答作为追问上下文，返回后仍需确认。本地独立预览需手动复制生成的文本。旧版画布需重新加载新版组件，当前新开的画布使用 workspace-v19.html。
3. 返回内联，刷新浏览器，在同一标签页点「重开原画布」。再次打开例题会建立独立工作区。演示宿主在 sessionStorage 中只保留最后一个工作区的访问凭证，关闭标签页后不会自动找回。

## 数据与宿主边界

- [MCP 服务](server/index.mjs) 用官方 SDK 注册内联资源和 16 个工具。其中 5 个用于首页。open_home 打开新卡片，get_home 和 home_action 供组件读取与导航，submit_draft 和 fail_draft 供模型回传本轮结果。open_workspace 接收题目、标题和首答，返回组件专用 _meta。get_workspace、save_document、begin_branch、decide_proposal、fork_node、layout_node、archive_branch、record_decision 限组件使用。stage_proposal 只返回提交状态，不能直接写正文。
- [组件](server/widget.js) 通过 App 调用工具和请求展示模式。追问通过 ui/update-model-context 将原题、选区、追问、工作区编号、节点、版本和请求编号交给模型，不含确认凭证。ui/message 只显示「关于『x > 0』，改成 x ≥ 0 呢」这样的自然语言。上下文传送失败时停止发送并显示错误。没有访问聊天页 DOM、任意历史、订阅推理或额外付费模型。
- 发送后约 1.5 秒开始读取提案，间隔逐步增至 5 秒，约 90 秒后停止。收到提案只显示预览，仍需手动确认。编辑正文时暂停，撤销至原文后恢复。超时或其他窗口更新后可点「刷新」。测试宿主模拟延迟回送。
- [存储](server/workspace.mjs) 用 SQLite 保存原题、首答、版本号及分支历史，文件在 server/data/。GITBRAIN_USER 和 GITBRAIN_PROJECT 由进程配置，只隔离本地数据，未实现远程用户鉴权。服务限制 IPv4 回环地址及来源，使用本机可信环境。一次只审阅一项，新追问或保存使旧提案失效。按 UTF-16 偏移复核选区。
- v5 的 [编辑器适配](server/manuscript.js) 复用 Web 的 documentExtensions、Markdown 读写与公式选区工具。原题与解答各挂载一个 Tiptap 实例，支持 Markdown 源码切换。划词时用带定位标记的副本复核原文位置，无法可靠定位或跨格式时请在源码模式选择。图片存储与 Web 工作区同步尚未接入。
- 真实联调需先核实[工作区授权](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)，再按[联调指南](https://developers.openai.com/plugins/deploy/connect-chatgpt)准备受控 HTTPS 或 Secure MCP Tunnel。部署前移除测试宿主、落实用户身份和项目授权、配置可信来源及组件域名。参见[官方组件协议](https://developers.openai.com/plugins/build/chatgpt-ui)。

## 单次联调

在仓库根目录运行 `node --test apps/chatgpt/server/*.test.mjs` 检查隔离。运行 `node apps/chatgpt/server/trial.mjs` 可启动仅监听本机的内存实例，15 分钟后自动关闭。每次启动生成新的端口及随机路径。该命令不会启动隧道。仅转发专用临时端口，保留完整路径，禁止转发日常开发端口。URL 持有者均可调用测试工具，勿记录或分享地址，限无敏感信息的例题。测试后关闭转发，临时文稿随进程退出清除。

在 [ChatGPT 插件目录](https://chatgpt.com/plugins) 点「＋ → 添加自定义 MCP 服务器」。可见表单只证明能进入创建流程，需成功调用工具才能确认实际权限。官方隧道需提前完成[组织授权、工作区关联与客户端配置](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels)。

在已有受控 HTTPS 联调环境中，将完整的临时地址放入当前进程环境变量 `GITBRAIN_TRIAL_URL`。从仓库根目录运行 `node apps/chatgpt/server/check-trial.mjs` 验证组件资源、读写与提案流程。脚本会创建独立例题并模拟提案，预期最后一行是 `PASS remote MCP fixture`。测试后关闭转发和临时实例，清除环境变量。此项只检查远端协议，ChatGPT 生成、宿主授权及组件交互仍要在网页另测。

更多结果见[个人测试报告](REPORT.md)。

## 自动分支与审阅

原题与首答分别显示为可编辑节点。划词追问后，回复自动生成带连线的节点。点节点内的「采纳修改」或「拒绝」审阅原文变更，关联解答另行确认。在分支底部直接输入可基于整个分支正文提问。点击发送或按 Enter 提交，输入法选词时不会发送。若已有待处理提案，需再次确认。未处理的提案会在再次确认追问后过期。旧版本没有展开的历史回复仍可手动展开。新节点保存一份独立的回复副本，也能继续划选追问。点击原文高亮可定位分支。拖标题移动、拖右侧边缘调整宽度，按「自动排布」恢复自动位置。「删除分支」需二次确认，节点和子树一起移入回收区。可从下方恢复，已失效的提案不会重新生效。「全览」缩放到整张画布，百分比按钮恢复原比例。布局单独保存，正文仍需点「保存编辑」。

[画布适配](server/canvas.js) 使用 [成员 1 的排布和测量算法](../web/src/nodeLayout.ts)。原文位置无法复核、节点折叠或切到源码时，虚线连接到父节点标题。节点折叠隐藏整篇正文。标题左侧的箭头只折叠对应章节。插件支持按分支恢复子树，支持多节点收束和逐段审阅，可合成新节点、手写和记录决策。文稿使用同一版本号，新追问或正文保存会使待处理提案失效。

运行 `node apps/chatgpt/server/canvas-edge.mjs` 验证逆序展开、连线和布局保存。测试只用临时 SQLite，截图输出到 server/dist/canvas-test.png。
