# 成员二测试报告 · DSH 摘录插件与真实跨端

**任务**　成员二 · DSH 插件验证与推广物料

**负责人**　成员二（实现：DSH 实现工程师；主代理组织、复跑并验收）

**分支**　`feat/dsh-plugin` → PR 目标 `codex/m0-foundation`

**提交（远端）**　`89e6f9ad` 接收端修复与预览质量 → `19c26aee` 正式 rc.4 bundle、验证脚本与文档 → `3587d080` 验证报告/推广物料 → `bc72f254` 暖纸摘录预览、焦点归还与减少动效 → `56ad6142` 44px 关闭热区与宿主断言 → `2a311b9e` 真实系统剪贴板首页回归 → `cbd92649` / `ac7f3394` / `9062775f` 稳定截图、最终报告与自包含试用包

**基线**　`codex/m0-foundation@88874927`

**正式包**　`dsh-gitbrain-capture@0.1.0`，[安装包](../../../apps/dsh/release/dsh-gitbrain-capture-0.1.0.tgz)，18,008 bytes，SHA-256 `77d512839779161e43b01c8e55698df9ab3b4149c643172cf3a4617af5f79cef`

**环境**　Windows 11 · DSH `0.3.0-rc.4`（2026-12-21 的 GitHub 最新 Release 与 npm `latest/next`，精确版本）· 官方 `@deepseek-ai/dsh-llm-mock-server@0.3.0-rc.4` · Node v24.14.0 · 内置 Electron-as-Node 运行时 · Microsoft Edge 159.0.4402.72（Playwright headless）

**数据**　仅合成会话与合成选句；没有真实聊天、真实模型调用、账号、费用或真实用户试用

## 1. 结论摘要

**最短的真实读取路径在最新版 DSH 上成立，并且已经以正式可安装包走完 Windows 真实剪贴板到真实 GitBrain 的两条落点。**

- 真实 DSH Web 的官方选区胶囊中追加纯文字动作 **「摘到 GitBrain」**；点击读取**当下**选区一次并冻结快照，打开底部「摘录校样」核对卡，确认后才写剪贴板。
- 成功态只说 **「已复制摘录，尚未导入」**，不自动打开 GitBrain、不自动导入、不读剪贴板、不调用模型。取消、关闭、Escape、遮罩不写剪贴板。
- Windows 真实剪贴板把 LF 变 CRLF；接收端在 `PasteBridge.tsx` 归一化后，真实 `Control+V` 可弹预览。首页确认后**新建话题**并可编辑；已有 `/#demo` 画布确认后**新增一个节点**、原根节点不变；全程 `/api/assist` 请求 **0**。
- **真实宿主 + 官方 mock 模型**验证（本轮返工后复跑）：E1 主套件 20/20、超长 3/3、E3 真实系统剪贴板 10/10（含暖纸预览、焦点归还与 reduce 淡入）、Plugin Manager 元数据 3/3、重启 1/1、forced-colors 模拟 1/1，共 **38/38**，页面异常 **0**。只有 1 条既有的 `/favicon.ico` 404 控制台记录，已在 §6 原样披露。
- 这不是真实用户验收：真实用户试用 0 人；真实付费模型、其他 OS/浏览器/DSH 版本、操作系统级剪贴板拒绝仍未验证。
- **独立评估定向复验**：评估师核对新包/哈希/构建/原始 38 项计数，并在首页最终构建上真实重放 Windows CRLF `Control+V`、焦点归还、暖纸预览与 reduce；确认 44px 热区、自包含试用归档与所有此前 P1/P2 关闭项，认为“可在已测范围内作为原型成果交付，无新增发布阻断”。真实 DSH 重装/重启重放仍是作者 E3，不是独立 E4。

## 2. 交付内容

### 2.1 DSH 本地 bundle（`apps/dsh/bundle/`）

- **包形态**：独立非 workspace 本地 bundle，`engines.dsh` 精确 `0.3.0-rc.4`；no-op Host；client bundle 只 `require('react')`，在构建期内联共享 `@gitbrain/bridge` 的 `selection/pack` 语义，不发布第二份 React，不读取 Node/文件/历史会话，不访问网络。
- **入口**：注册官方 `conversation.chat.selection-actions`（由内置 message-quotes 选区胶囊承载），不替换原引用动作、不自造全局选区监听；以 `useSessions` 取当前会话标题，取不到回退「DSH 摘录」。
- **快照模型**：每次点击只调用一次 `readText()`；空/纯空白/超 32,000 字符不打开旧内容，给可见 `role="alert"`；合法时冻结 `{sessionId,title,text}` 于内存，`sessionId` 不进协议；`packSnapshot` 仅输出 `version/title/text`，不含 URL、消息 ID、偏移。随后收起宿主胶囊。
- **核对界面**：在 `shell.overlay` 注册，原生 `<dialog>.showModal()` 提供 top-layer 与背景 inert；`aria-modal=true`、标题容器初始焦点、Tab/Shift+Tab 留在内部、原文 `<pre tabIndex=0>` 可键盘滚动。>520px 为底部居中校样卡（最大宽 600px），≤520px 为贴底上掀 sheet；只使用 DSH 主题 token，支持浅/深色与 forced-colors 映射。卡片关闭与底部错误提示关闭按钮均为 **44×44 CSS px** 热区，已由真机脚本实测断言。
- **复制与状态**：`review → copying → success | error`。优先 `navigator.clipboard.writeText`，失败才在打开的 dialog 内挂临时只读 textarea 用 `document.execCommand('copy')`（发现并修复 body 下 textarea 被 modal inert 导致假成功的问题）。只有 Promise resolved 或 `execCommand===true` 才进入成功；复制中禁用确认/取消/关闭、阻止 Escape/遮罩/重入；失败保留原文、显示准确错误与重试；成功不自动关闭，点「完成」才清理。
- **包装元数据**：`package.json`、`cordis.patch.yml`、`index.js`、`client.js`、`locale/{en,zh}.json`、原创三线墨脉 `icon.svg`、无文字原创 `docs/preview.svg` 与 `docs/DETAIL*.md`、README；`files` 覆盖运行所需。实际 tgz 含 11 个文件，无 node_modules、测试、证据或本机路径。
- **构建**：`node apps/dsh/bundle/build.mjs` 可复现 `client.js`（33,617 bytes，SHA-256 `9ef5660b19e3d15ec638588163eaf19f5fd32d7207939c0e19ea8b171e2813b0`）；`--check` 验证字节一致；未新增依赖或改锁文件。

安装、启用、重启、停用与卸载见 [插件说明](../../../apps/dsh/bundle/README.md)。原则：只在隔离测试配置、合成数据使用；安装即信任整包，没有逐次插件授权弹窗；停用/卸载去掉入口，不自动删除已导入 GitBrain 的文稿。

### 2.2 接收端 Windows 修复（`apps/web/src/features/bridge/PasteBridge.tsx`）

- **真实阻断**：调研中在 Windows Chromium 写入 `GitBrain/1\n…` 后，`navigator.clipboard.readText()` 与真实 `Ctrl+V` 的 `clipboardData.getData('text/plain')` 均为 `GitBrain/1\r\n…`；基线只认 `GitBrain/1\n` 前缀，会直接忽略。
- **修复**：接收端把 `\r\n`/孤立 `\r` 归一为 `\n`，再用共享前缀判断并交给严格 `unpack`；不改 `pack()` 前缀、不改 `packages/bridge` 公共接口、不改严格协议校验。普通非协议粘贴保持原生进入输入框。
- **预览质量与落点**：`128038a` 在 `PasteBridge.tsx` 内给“核对摘录”加了 **scoped 暖纸样式**（纸白 `#fffefb`、墨色 `#23211f`、朱砂原文边线 `#a64b35`、圆角卡片与遮罩淡入），未改共享 Overlay 结构与其它调用方；题名「核对摘录」、会话标题标签、原文可滚动字面显示；隐私句限定为“导入只写入当前浏览器本地存储，不自动调用模型；以后主动续写时相关段落会交给配置的模型”；忙碌时按钮写“正在导入…”并带 `aria-busy`，取消/关闭在忙碌中均被拦住；失败保留预览并可重试。关闭/取消/Escape/遮罩后焦点回到打开它的输入框；`prefers-reduced-motion: reduce` 下取消 dialog 与 backdrop 的淡入动画。
- **共享影响**：同一修复让所有经 Windows 系统剪贴板到达 Web 的 GitBrain/1 来源受益（包括 ChatGPT 来源）；旧 `capture.spec.ts` 原样通过。本轮新增真实系统剪贴板 + 真实 `Ctrl+V` 的首页预览/取消/重试导入回归；此共享微修需负责人/成员三评审。

### 2.3 推广与转发物料

- 内部一页建议：[dsh-promotion.md](../dsh-promotion.md)（目标假设、渠道/成本、试用与 ITT/PP 统计、建议阈值、下一步证据门、话术底线）。
- 可转发文案：[dsh-trial.md](../dsh-trial.md)（情境、三步、边界、安装/停止、隐私、试用邀请与四个问题）。
- 定稿设计单页：[PDF](../media/member-02/dsh-trial-onepager.pdf) · [PNG](../media/member-02/dsh-trial-onepager.png) · [自包含 HTML](../media/member-02/dsh-trial-onepager.html)。A4 单页；暖纸/深墨/朱砂与原创“一句分叉，落笔成稿”母题；文字由 Edge 实际渲染 PDF 校验：1 页、49 条事实/边界文案全部命中、无禁用营销词。PDF/PNG/HTML 的 SHA-256 分别为 `44424ccc…`、`6b6a6afc…`、`118897a1…`。
- **状态**：物料已完成、可经负责人核对后在获授权的内部渠道转发；本轮没有外发、招募或联系任何人；真实用户数据仍为 0，不能写成已获市场验证。
- **自包含转发包**：[dsh-gitbrain-capture-0.1.0-trial-kit.zip](../../../apps/dsh/release/dsh-gitbrain-capture-0.1.0-trial-kit.zip)（约 1.14MB，SHA-256 `42abe3bc…`）。内含安装/停用/隐私/分工说明 README、单页 PDF/PNG/HTML、当前正式 tgz 与 `SHA256SUMS.txt`；单独转给同学时不再缺少安装步骤或插件包。邀请与反馈仍由负责人通过获授权的内部渠道发出，不附任何未授权联系方式。

## 3. 真实宿主验证

**环境隔离**：全新 `DSH_HOME`、专用 profile `gb-capture-qa`、独立端口（DSH Web 54733、mock 54734、GitBrain preview 4193）；由官方 CLI 安装/移除/重装 tgz。未使用/修改当前用户的 `desktop` profile 或 53701 GUI；未产生真实模型费用。所有隔离进程已按精确 PID 停止，端口释放；原始含访问 token 的启动日志未进入仓库或报告。

**证据等级**：E3（作者运行、可复跑的隔离环境原始证据）+ 真实宿主/真实 DOM/真实系统剪贴板与真实 `Ctrl+V`；模型回答由官方 mock server 生成。`*.mjs` 验证脚本已随 bundle 入库，参数化 env 读取隔离日志，只在内存解析本机地址，不打印 token。独立评估师复验见 PR 讨论，不等同于作者自测。

### 3.1 正式包加载与生命周期

| 项目 | 结果 |
| --- | --- |
| 官方 CLI 安装 tgz → profile 自动 include `dsh-gitbrain-capture` | 通过 |
| 干净移除 → dependencies 与 `dsh.profile.bundles` 项均消失；重新安装恢复 | 通过 |
| 重启同一 profile 后仍加载 | 通过（RESTART-01） |
| 真实 Plugin Manager 中文列表/详情：标题 `GitBrain 摘录 v0.1.0`、描述、运行中、36px 图标 ×2、640×300 详情图 `complete=true` | 3/3（META-01..03） |
| 英文 locale 经包/测试校验；真实 UI 未切换英文单独查看 | U |

### 3.2 E1：选区、核对、剪贴板、错误与适配

| 用例组 | 实际观测（合成回答） | 结果 |
| --- | --- | ---: |
| 真实拖选与入口 | 鼠标拖选「压力降低时，沸点也会降低。」→ 原生胶囊出现 “引用文本 / 摘到 GitBrain”；选区精确 | 通过 |
| 冻结与模态 | 点击后宿主胶囊/选区收起，核对卡 `role=dialog`、`:modal=true`；初始焦点在 H2 标题，不在确认；标题=当前会话标题、原文精确；无 URL/messageId/sessionId；Tab/Shift+Tab 全程在 dialog 内，背景按钮不可命中 | 通过 |
| 取消与旧值 | Escape、取消、关闭、点遮罩四路均关闭且剪贴板哨兵不变；A→B 只显示/使用 B；清空选区后旧按钮坐标不打开旧内容 | 通过 |
| 确认复制 | 真实系统剪贴板写入一次；原始文本为 CRLF 前缀+JSON，keys 仅 `text,title,version`，`text` 与所选逐字相同；只在确认后写；成功后标题「已复制摘录，尚未导入」、角色 status 宣告下一步、1600ms 后仍未自动关闭、URL 不变、mock 请求 0；点完成节点归零 | 通过 |
| 正在复制 | 延迟 Promise 时按钮「正在复制…」、主/取消/关闭 disabled、`aria-busy=true`；Escape/遮罩/背景点击/再次调用均无效，写入计数仍 1；Promise resolve 后才成功 | 通过 |
| 失败与回退 | 注入 `writeText` reject + `execCommand=false` → `role=alert` 错误、原文/限制保留、剪贴板哨兵不变、可“再试一次”恢复成功；仅 `writeText` reject 时走原生 `execCommand` 回退，真实剪贴板写入成功才进入成功态（回退 textarea 放在打开的 dialog 内修复 inert） | 通过 |
| 无预授权 | 独立无 `grantPermissions` context 中 Chromium 报 clipboard-write `granted` 并成功，未出现可观测权限弹窗；真实 OS 权限被拒未自然触发 | 部分/U |
| 长文 | 845 字符/18 行选文完整显示在内部滚动区，`scrollHeight 641 > clientHeight 331`；复制 wire 文本等长且逐字相同 | 通过 |
| 390 窄屏 | sheet 宽 390、贴底、高约 370px、无横向溢出；取消/复制按钮 172×44，**关闭 44×44**；整卡 44px 最小热区经实测断言；Escape 不写剪贴板 | 通过 |
| 浅/深主题与对比 | 真实浅/深 token 渲染；计算对比：深色标题 10.91、标签 7.57、原文 15.03、限制 9.25、主按钮 11.57；浅色标题 18.17、标签 5.57、原文/按钮 18.9、限制 5.8（均 ≥4.5:1） | 通过 |
| 重复/刷新/清理 | 20 次真实拖选→打开→Escape，最终 overlay/style/dialog[open] 均 0、0 pageerror；刷新后节点归零，下次新选区仅显示新值 | 通过 |
| 超长（overlong） | 33,605 字符合成回答由 DOM Range 构造选区（其余链路真实）→ 底部 `role=alert` 提示超 32,000，不打开核对、不写剪贴板；提示关闭按钮 **44×44**，可关闭提示，0 pageerror | 3/3 |
| 高对比 | Playwright `forcedColors:'active'` 模拟下边框映射 CanvasText/ButtonText，标题聚焦、按钮可操作、Escape 关闭；不是实际切换系统主题 | 1/1 |

补充：插件在复制成功前后没有调用宿主 `readText`；只读一次发生在点击入口时；`clearSelection`/`dismiss` 之后才由已冻结快照生成协议。没有网络/模型调用（E1 交互期间 mock 端口请求 0）。关闭后原胶囊按钮已被宿主卸载，原生 dialog 将焦点还给宿主会话容器 `DIV`（不是 body，也非我们强制选择）；若原控件仍连接才尝试还原，记录为限制。

### 3.3 E3：正式 DSH → 真实 Windows 系统剪贴板 → 真实 GitBrain `Control+V`

同一 Edge 浏览器 context 中两个真实页面。剪贴板通过真实系统写入/读取，粘贴用 `page.keyboard.press("Control+V")` 聚焦真实 textarea/标题框，不是手工派发合成 ClipboardEvent。GitBrain 为本分支当前 HEAD 的生产构建 preview，已包含 `128038a` 的暖纸预览；首页其它布局/视觉的最终集成以负责人复验为准。

| 用例 | 观测 | 结果 |
| --- | --- | ---: |
| E3-01 | 正式插件复制句 A → 系统剪贴板原始为 `GitBrain/1\r\n{...}`，JSON 仅 version/title/text，text=A | 通过 |
| E3-02 | 在 GitBrain 首页按真实 Ctrl+V → 弹出暖纸「核对摘录」（背景 `rgb(255,254,251)`、标题 `rgb(35,33,31)`、原文朱砂边线 `rgb(166,75,53)`），预览标题=会话标题、原文=A，输入框仍空、hash 仍空；真实 paste 事件是 CRLF，归一后等于剪贴板；0 `/api/assist` | 通过 |
| E3-03 | 点取消 → dialog 关闭，输入与路由不变，**焦点自动回到打开它的 `textarea[aria-label="开启话题"]`**，0 模型请求 | 通过 |
| E3-04 | 再次 Ctrl+V → 确认“导入为新话题” → 只新建一个 UUID 话题，标题正确，正文导入前逐字=A，`contenteditable=true`；实际追加“（真实 Ctrl+V 导入后可编辑）”后保留；0 模型请求 | 通过 |
| E3-05 | 正式插件重新真实拖选并复制句 B → 系统剪贴板 text=B，旧 A 不残留 | 通过 |
| E3-06 | 打开 `/#demo`，真实 Ctrl+V → 预览显示 B 与会话标题；取消前子节点 0；0 模型请求 | 通过 |
| E3-07 | 取消 → 子节点 0、根节点文本不变、hash 仍 `#demo`、**焦点自动回到 `input[aria-label="文稿标题"]`**、0 模型请求 | 通过 |
| E3-08 | 再粘贴并确认“导入为节点” → `.paper.child` 恰 1 个，正文=B，标题=会话标题，可编辑；根节点前后不变，hash 仍 `#demo`，0 模型请求 | 通过 |
| E3-09 | 独立 `reducedMotion:'reduce'` context 的真实 Ctrl+V：暖纸核对卡背景/边线仍正确，`animation-name:none`、`animation-duration:0s`；Escape 后焦点回到输入框，0 模型请求 | 通过 |
| E3-10 | 应用 pageerror 0、应用流程 console error 0；另有基线 `/favicon.ico` 404 一条，原因独立确认，不计为应用错误但保留原始记录 | 通过（带说明） |

**实际结果与边界一致**：该链路只从正式 DSH 选区带出可见文本投影+会话标题；没有消息级定位或来源 URL。用户自己发的消息也会出现同一选区动作；能力说明称“聊天里选中的文字”，主演示选择回答。我们没有承诺整条回答摘取、原 Markdown 格式、自动写入已有初稿、回填或写回聊天。

## 4. 本地自动检查

| 命令 | 结果 |
| --- | --- |
| `node apps/dsh/bundle/build.mjs --check` | 退出 0；`client.js` 可复现 |
| `npm run typecheck` | 退出 0 |
| `npm test`（实现工程师与主代理分别复跑） | **48 项：47 通过，0 失败，1 跳过**；跳过是既有 BGE 可选权重测试。新增 `tests/dsh-protocol.test.ts` 6 项、`tests/dsh-bundle.test.ts` 3 项全部通过 |
| `npm run build -w @gitbrain/web` | 退出 0 |
| `npx playwright test tests/capture.spec.ts tests/capture-crlf.spec.ts --reporter=line` | **9/9 通过**（旧 capture 1 + CRLF/协议/失败/画布/焦点/暖纸 reduce/真实系统剪贴板共 8） |
| 主代理 `npm run check`（返工后最终复跑） | 退出 0（48 项：47 通过 / 0 失败 / 1 跳过；全仓 typecheck、构建） |

新接收端测试覆盖：LF / CRLF / 孤立 CR 等价；多段空行、缩进、HTML/Markdown/emoji 字面；32,000 字符可导入、32,001 拒绝且保留输入；错误协议显示可读错误；真实普通文本 Ctrl+V 仍原生进输入框；失败保留预览并重试；取消不写；首页新话题可编辑；画布新增节点不改根节点；0 模型请求；Escape/取消/关闭/遮罩/错误态焦点归还；暖纸颜色与 reduce 取消淡入；真实系统剪贴板 + 真实 Ctrl+V 在首页取消、重试导入。既有 `tests/capture.spec.ts` 未改动且通过。

## 5. 关键决策与已修复问题

| 问题 | 影响/证据 | 处理 |
| --- | --- | --- |
| **Windows CRLF 导致真实粘贴被忽略** | 调研在真实 Windows Chromium 实测剪贴板与 paste 事件均为 CRLF；基线 LF-only `startsWith` 会直接忽略 | `PasteBridge` 接收归一化；真实 Ctrl+V 已在 E3 两路径复验 |
| 静默复制不可核对 | 旧任务要求展示将复制内容；用户强调可控 | 点击入口冻结快照打开核对卡；写剪贴板需要第二次确认；所看即所复制 |
| `execCommand` 回退在原生 modal 中假成功 | 回退 textarea 挂 body 时处于 inert，`select()` 未获取内容但曾返回 true | 挂到打开的 dialog 内部并再次真实读取剪贴板验证；未成功不显示成功态 |
| 独立评估后的定点返工 | 核对卡关闭热区偏小；落点预览与首页的暖纸/墨色不统一、缺焦点归还与 reduce 处理 | 关闭按钮与提示关闭按钮放大到 **44×44** 并加真机断言；`PasteBridge` 内 scoped 暖纸预览；关闭/取消/Escape/遮罩归还输入框焦点；reduce 下无淡入；补真实系统剪贴板首页回归，E3 复拍新版预览 |
| 版本兼容 | 旧 notebook/canvas 锁 0.3.0-rc.1，rc.4 校验会拒绝；caret 会接受未测后续版 | 精确 `engines.dsh="0.3.0-rc.4"`，只声明已测版本 |
| 能力边界不夸大 | 选区是 DOM 可见投影、无 messageId/url | 不显示 URL/来源位置/“已同步”；标题称“会话标题”；只读当前选区，禁止后台读取；不实现整条回答、写回或定位 |
| 选择取消与截图更新 | 在原生 dialog 内，模态会挡住正常会话切换 | 关闭/完成/刷新/卸载清快照；不做跨插件 DOM 监听；若宿主外加强制切换保留本次显示直到关闭，下次绝不复用 |

## 6. 未测项、偏差与风险

1. **真实付费模型与回答质量**：验证用官方 mock server 和合成文本，不证明真实模型内容质量、费用或联网工具结果。
2. **真实用户与首用/推广价值**：0 名真实用户；并未完成首页首用或插件价值用户测试。推广文档的阈值是建议而非结果。
3. **操作系统级剪贴板拒绝**：无预授权 context 在测试中仍报 `granted` 并成功；未自然触发权限弹窗/拒绝。失败路径通过真实浏览器 API/DOM 故障注入，`execCommand` 成功回退已读回真实剪贴板验证。
4. **平台范围**：只实测 Windows + Edge/Chromium + DSH 0.3.0-rc.4 Web；未测其他 DSH 版本、Electron 外壳、Firefox/Safari、macOS/Linux。`forced-colors`/reduce 为浏览器模拟；对比度是所列状态的文本测量，非完整 WCAG 审计/真实读屏器。
5. **英文界面**：locale 文件与元数据经包校验，真实 Plugin Manager 只验了中文页面。
6. **会话切换/焦点限制**：原生模态阻挡正常会话切换，未监听外部强制路由；关闭后原胶囊已卸载，焦点落宿主会话容器 `DIV`，未强行安排。原控件仍连接时会尝试归还。
7. **既有 `/favicon.ico` 404**：GitBrain 静态资源未含 favicon，本分支不处理范围外公共资源。DSH 页面与流程 0 console error；GitBrain preview 首次加载有这一条 404，原样记录。
8. **独立评估与本轮返工**：独立评估首轮为有条件通过，发现的问题已逐项处理并返工；评估师定向复验关闭 P1-01 与 P2-01…P2-06，并将 D7 视觉升为 4 优秀（已测范围）、D8 维持 3 良好、D11 升至 4 良好。真实 DSH 独立重装、真实用户/IME/完整无障碍等仍为 U。
9. **分支集成**：E3 生产构建已包含暖纸预览，真实 Ctrl+V 首页/画布截图已替换为返工后的版本；本分支单独保留集成分支合并前的首页布局。主代理另把两分支最终提交合入临时集成树并复跑全部测试及真实 E3 **10/10**（见 PR 说明），集成新首页外观以 `feat/homepage-ui` 为准，不把本分支旧首页布局当作最终首页。

## 7. 截图证据

真实隔离 rc.4 中的入口、核对、状态与主题（选取的最终脱敏截图）：

本轮返工后的截图已替换媒体目录：DSH 核对卡/窄屏/长文/超长提示为 44px 关闭热区的最终包；GitBrain 首页与画布为真实 Ctrl+V 拍到的新版暖纸预览（首页、导入后新话题、画布预览、新增节点，均重新采集）。

| 选中后原生胶囊 | 核对卡（深色） | 核对卡（浅色） |
| --- | --- | --- |
| ![选中选区与摘到 GitBrain](../media/member-02/dsh-pill.png) | ![核对摘录深色](../media/member-02/dsh-review-dark.png) | ![核对摘录浅色](../media/member-02/dsh-review-light.png) |

| 已复制，尚未导入 | 剪贴板失败与重试 | 复制中锁定 |
| --- | --- | --- |
| ![成功态](../media/member-02/dsh-success-dark.png) | ![失败态](../media/member-02/dsh-error-dark.png) | ![复制中](../media/member-02/dsh-copying-dark.png) |

390 窄宿主、长文内部滚动、插件管理元数据：

![390 窄屏核对卡](../media/member-02/dsh-narrow-390-dark.png)

![长文内部滚动](../media/member-02/dsh-long-dark.png)

![Plugin Manager 中文详情](../media/member-02/dsh-plugin-manager-zh.png)

真实 Windows 系统剪贴板 → `Control+V` → GitBrain 当前分支构建（暖纸核对预览；首页布局为集成分支合并前版本，完整新首页见 `feat/homepage-ui` PR）：

| 首页核对摘录 | 首页导入后的新话题（已追加编辑） |
| --- | --- |
| ![首页核对摘录](../media/member-02/gitbrain-preview-home.png) | ![新话题可编辑](../media/member-02/gitbrain-imported-topic.png) |

| 已有画布核对摘录 | 画布新增一个可编辑节点 |
| --- | --- |
| ![画布核对摘录](../media/member-02/gitbrain-preview-canvas.png) | ![画布导入新增节点](../media/member-02/gitbrain-imported-node.png) |

## 8. 复验入口

- 正式包与安装：[apps/dsh/bundle/README.md](../../../apps/dsh/bundle/README.md)、[release tgz](../../../apps/dsh/release/dsh-gitbrain-capture-0.1.0.tgz)。建议在新 `DSH_HOME`/新 profile 安装，不复用作者 QA profile。
- 在干净检出分别运行：`node apps/dsh/bundle/build.mjs --check`；`npm run check`；`npx playwright test tests/capture.spec.ts tests/capture-crlf.spec.ts --reporter=line`。
- 真实宿主脚本：`apps/dsh/bundle/tests/create-session.mjs`、`verify-host.mjs`、`verify-e3.mjs`、`verify-overlong.mjs`、`verify-metadata.mjs`、`verify-restart.mjs`、`verify-forced-colors.mjs`。所需 env（`DSH_WEB_LOG`、`EVIDENCE_DIR`、`GITBRAIN_URL` 等）与 mock 启动前提见 bundle README；脚本只读取隔离日志并在内存提取访问地址，不打印 token；脚本不会触碰 53701 或 `desktop` profile。
- 未提交的临时 QA 数据不属于复验前提；不要把含 token 的启动日志或带本地用户路径的原始截图附到 PR。
