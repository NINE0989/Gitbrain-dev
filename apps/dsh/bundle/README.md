# dsh-gitbrain-capture

在 DeepSeek Harness（DSH）聊天里选中可见文字，先核对再复制为 `GitBrain/1` 纯文本摘录，随后在 GitBrain 里粘贴、再次核对并导入。

> 当前版本 `0.1.0`，是本地安装包，不是已发布到插件市场的条目。已针对 **DSH `0.3.0-rc.4` Web + Windows Edge + 官方 mock 模型** 做隔离实测；没有真实付费模型调用，也没有真实用户试用数据。支持版本刻意写成精确的 `"engines": { "dsh": "0.3.0-rc.4" }`；未测试其他 rc 或正式版，不用 caret 冒充兼容承诺。

## 用户会看到什么

1. 在 DSH 聊天气泡或回答里拖选文字后，原生“引用文本”旁边出现纯文字入口 **摘到 GitBrain**。
2. 点击时只读取一次当前选区，冻结选文和会话标题，收起宿主胶囊，打开底部居中的 **核对摘录 / 摘录校样** 卡。
3. 卡里显示 **会话标题**、**选文原文** 和复制限制；初始焦点在标题，不在确认按钮。Tab / Shift+Tab 只在弹层内循环，Escape、取消、关闭按钮和点遮罩都可放弃，且不碰剪贴板。
4. 点 **复制摘录** 后写入系统剪贴板；此时按钮显示“正在复制…”，取消、关闭、Escape 和遮罩暂时失效。
5. 成功后标题变为 **已复制摘录，尚未导入**，给出 GitBrain 首页与已有画布两种去向；**不会自动关闭，也不会自动打开 GitBrain**。点 **完成** 才关闭并清理。
6. 到 GitBrain 按 `Ctrl+V`，核对 GitBrain 的“核对摘录”预览，再确认导入为新话题或画布新节点。

它复制的是用户已经看到并选中的**可见文本投影**，不是 DSH 的原始 Markdown，也不包含公式/表格/代码格式保真。

## 边界与不承诺项

- 只含 `version`、`title`、`text`；`title` 来自当前会话的 `displayTitle` / `title`，取不到时用 `DSH 摘录`。不包含 URL、消息 ID、消息偏移或跳回原消息的链接。
- 只读取一次用户点击时的选区。快照只在内存里，单次打开有效；关闭、完成、页面卸载或插件卸载即丢弃，不使用 `localStorage` / `sessionStorage` / IndexedDB 暂存选文。
- 不读历史会话日志，不调用模型，不写回聊天，不改动输入框，不自动发送，不访问网络。Host 侧是 no-op，没有 RPC、文件或存储服务。
- 点击复制前不会写剪贴板；取消、关闭、Escape、点遮罩也不会写。只有用户点“复制摘录/再试一次”才写。
- 复制成功只代表浏览器接受了写入，不代表已导入 GitBrain。导入仍由用户在 GitBrain 确认；GitBrain 导入只写该浏览器本地存储，以后用户主动续写时相关段落会交给已配置的模型。
- 上限遵循共享 bridge：原始选文（trim 前）最多 32,000 个 UTF-16 代码单元，标题 trim 后最多 300，超限不静默截断。空选、纯空白、超限和失败会保留原文并提供可读错误。
- 模态打开时，正常会话切换被浏览器 top-layer 阻挡。本版没有监听其他插件 DOM 来猜测会话切换；若宿外在别处强制改变路由，已冻结的本次快照不会被改写，关闭后也不会在下次打开时复用。页面卸载/插件卸载由清理路径关闭。
- 关闭时，若原“摘到 GitBrain”胶囊已被宿主卸载，则不强行把焦点塞到别处；实际落点可能是 `body`（见验证报告）。若原控件仍连接，会尝试还原到它。
- 只在加载了内置 `message-quotes` 选区胶囊、并启用本插件的 DSH Web profile 中工作；若宿主没有该选区入口，本插件不会自造全局选区监听。

## 安装前提

- DSH `0.3.0-rc.4`（精确版本；安装与程序内校验器都会检查）。
- 可用的 DSH Web 页面（`dsh web` / 当前桌面应用的 Web 界面）。本包是普通 bundle，不需要 npm registry 运行依赖。
- 能正常选中聊天文字并出现原生“引用文本”。本包注册在官方 `conversation.chat.selection-actions` 子槽，不替换原引用动作。
- 不要安装到正在使用的日常 `desktop` profile 来做试验；建议用独立 `DSH_HOME`、新 profile 和空闲端口。

## 安装

本目录就是可安装的本地 bundle。仓库同时附带已构建的 `apps/dsh/release/dsh-gitbrain-capture-0.1.0.tgz`；跑 `npm pack` 可在本地重新生成同内容包，校验 SHA256 后再安装。

### 本地 tgz

在已安装 DSH rc.4 的环境里，用官方插件管理命令（`<profile>` 换成专用 profile，例如 `gb-capture-qa`）：

```powershell
dsh plugin --profile gb-capture-qa add <仓库目录>\apps\dsh\release\dsh-gitbrain-capture-0.1.0.tgz
```

若通过本机应用内的独立 Node 运行器调用，等价命令是把 `dsh` 换成 `DeepSeek Harness.exe` + `app.asar/.../dsh/lib/bin.js`，并设 `ELECTRON_RUN_AS_NODE=1`；独立 QA 脚本采用这一方式。安装后首次启动该 profile 时，DSH 会完成依赖链接，并把 `dsh-gitbrain-capture` 追加到 profile 的 `dsh.profile.bundles`。

### 本地目录

也可以用官方 `dsh plugin --profile <profile> add <本目录绝对路径>`，或在 DSH 的 **Plugins → Add plugin** 里选择本目录。目录安装会把 profile 依赖链接到工作区，因此适合开发；`files` 只影响 npm tgz 内容，不会裁剪被链接的目录。交付安装优先使用 tgz。

### GitHub / raw 链接

本包尚未发布到插件市场，也还没有已合入的远端地址。PR 合入并产生可验证的 commit / tag 后，再由维护者补 GitHub 安装链接；现在不写未经验证的 URL 或 `raw.githubusercontent.com` 命令。

### 启用、停用、重启与卸载

- **启用**：安装后重启/重新合成 profile，DSH 应自动把包列入 `dsh.profile.bundles`；在 **Plugins** 页确认 `GitBrain capture` 行存在并处于启用状态。若之前被手动停用，在该行重新启用并重开对话页。
- **停用**：在 **Plugins** 页关闭该 bundle，或从 profile 的 `dsh.profile.bundles` 列表中移除后重启。入口消失；已经复制到剪贴板或导入 GitBrain 的内容不会回滚。
- **卸载**：在 **Plugins** 页移除；或运行 `dsh plugin --profile <profile> remove dsh-gitbrain-capture` 后重启该 profile 并确认条目消失。卸载不会删除已导入 GitBrain 的文稿、草稿或版本历史；需要的话由用户在 GitBrain 内另行清理。
- 本插件没有 Host 配置、凭据、数据库迁移或后台服务；停止后不残留进程或网络请求。

## 使用

1. 在 DSH 对话里选中一句或一段可见文字；原生胶囊出现后点 **摘到 GitBrain**。
2. 核对 **会话标题** 和 **选文原文**；正文较长时在原文框内滚动。确认正确后点 **复制摘录**。
3. 看到 **已复制摘录，尚未导入** 后，打开 GitBrain：
   - 加入新话题：回 GitBrain 首页，在输入框直接按 `Ctrl+V`，核对 GitBrain 的“核对摘录”，再点 **导入为新话题**。
   - 加入已有文稿：先进入该文稿的画布，再按 `Ctrl+V`，核对后点 **导入为节点**。
4. 导入后内容按纯文本段落落入文稿，可继续编辑。GitBrain 导入本身不调用 `/api/assist`；之后主动续写才会请求已配置的模型，可能计费。

## 权限、剪贴板与数据流

| 步骤 | 数据与作用范围 |
| --- | --- |
| 点击入口 | 调一次宿主提供的 `readText()`，读取当前允许选区；用 `useSessions` 取当前会话标题。只读，不写剪贴板、不写存储。 |
| 打开核对 | 快照 `{sessionId, title, text}` 仅存于客户端模块内存；`sessionId` 不进入协议。立即 `clearSelection()` / `dismiss()` 收起胶囊。 |
| 复制摘录 | 由 `@gitbrain/bridge` 的 `pack` 生成 `GitBrain/1\n` + JSON。优先 `navigator.clipboard.writeText`；失败才尝试临时只读 textarea + `document.execCommand('copy')`。成功只在 Promise resolved 或 `execCommand` 返回 `true` 后成立。 |
| 失败 | 保留原文、标题和限制说明；显示 `role="alert"` 的“没有复制成功。请检查系统剪贴板权限后再试。”，提供 **再试一次** / **取消**。不进入成功态。 |
| 成功 / 完成 | 成功态不自动关闭；点完成或取消/Escape 后清空快照与监听。系统剪贴板是插件之外的 OS 共享资源，可能被其他应用读取。 |
| GitBrain 接收 | 真实 Windows 剪贴板可能把 LF 变为 CRLF；GitBrain 接收端先归一化换行再校验协议。导入只写该浏览器的本地存储，不改 DSH 聊天。 |

本插件不请求 Host 权限、不读取宿主凭据，也不发遥测。安装插件本身等于信任该 bundle 在浏览器内的代码。

## 故障排查

- **胶囊里没有“摘到 GitBrain”**：确认 DSH 与包都是 `0.3.0-rc.4`；确认原生“引用文本”本身出现；确认 `GitBrain capture` 已启用且页面已重新加载；检查是否禁用了 `message-quotes`。仅安装成功不代表客户端 bundle 一定加载成功。
- **点复制后报权限错误**：检查系统/浏览器剪贴板权限和页面上下文。内置回退使用临时 textarea 与 `execCommand('copy')`，若两条路径都失败，原文会保留，可点“再试一次”或重新选择后复制。
- **复制成功但 GitBrain 没有弹预览**：确认复制时看到成功态，且 GitBrain 页面已包含 Windows CRLF 接收修复；直接按 `Ctrl+V` 而不是粘贴其他文本。普通文本仍应原生进入输入框。
- **选文太长**：超过上限时不会打开旧内容或写剪贴板，底部会提示缩短选区；请手动缩小选区后重新点击。
- **读取选区为空**：选区可能已被清除或移动。重新拖选后点击入口；本插件不会回退到上次快照。
- **没有复制却浏览器提示粘贴内容变了**：检查是否有其他插件/脚本或系统剪贴板管理器改写剪贴板；本插件成功后不读取剪贴板，也不自动发送。

## 开发、构建与测试

仓库根目录安装依赖后执行（无额外 npm 依赖；构建使用工作区现有 `esbuild`，它由 Vite 带入根 `node_modules`）：

```powershell
node apps/dsh/bundle/build.mjs
node apps/dsh/bundle/build.mjs --check
node --test tests/dsh-*.test.ts
npm run typecheck
npm test
npm run build -w @gitbrain/web
npx playwright test tests/capture.spec.ts tests/capture-crlf.spec.ts --reporter=line
```

`build.mjs` 从 `src/client.tsx` 打包并内联 `@gitbrain/bridge`，把 React 留作唯一外部 `require('react')`；`client.js` 是可复现生成物，应提交。生成器会拒绝 `react/jsx-runtime`、宿主包、Node 内置模块或浏览器存储 API 混入，并校验 `require` 列表只有 `react`。

纯函数与 bundle 形状测试在仓库根 `tests/dsh-protocol.test.ts`、`tests/dsh-bundle.test.ts`，不依赖真实宿主，会随默认 `npm test` 运行。真实宿主脚本都在本目录 `tests/`，需要显式提供隔离环境，**不会**被默认 `npm test` 启动：

| 脚本 | 验证内容 | 所需环境变量 |
| --- | --- | --- |
| `tests/create-session.mjs` | 通过真实 DSH Web 输入框和官方 mock server 创建一个合成会话 | `DSH_WEB_LOG`；可选 `DSH_PROMPT`、`GITBRAIN_MOCK_MODE=overlong`、`DSH_CREATE_RESULT`、`DSH_CREATE_SHOT` |
| `tests/verify-host.mjs` | E1：真实拖选、模态/焦点、取消/切换、真实剪贴板成功/失败/重试/`execCommand` 回退、复制中锁定、长文、390 窄屏、浅色、20 次开关、刷新清理 | `DSH_WEB_LOG`；可选 `EVIDENCE_DIR` |
| `tests/verify-e3.mjs` | E3：DSH 正式插件写系统剪贴板 → 真实 `Control+V` → GitBrain 首页新话题与 `/#demo` 新节点的预览、取消、确认、可编辑、零模型请求 | `DSH_WEB_LOG`、`GITBRAIN_URL`；可选 `EVIDENCE_DIR` |
| `tests/verify-overlong.mjs` | 真实超长合成回答（>32,000 字符）的底部错误与无旧内容、无剪贴板写入 | `DSH_WEB_LOG`；可选 `EVIDENCE_DIR`；需 overlong mock 会话 |
| `tests/verify-metadata.mjs` | 真实 Plugin Manager 中的中文标题/描述/图标/详情图和运行状态 | `DSH_WEB_LOG`；可选 `EVIDENCE_DIR` |
| `tests/verify-restart.mjs` | DSH 进程重启后已保存 profile 仍加载入口与核对弹层 | `DSH_WEB_LOG`；可选 `EVIDENCE_DIR` |
| `tests/verify-forced-colors.mjs` | Playwright 模拟 `forced-colors: active` 高对比下弹层仍可读可操作 | `DSH_WEB_LOG`；可选 `EVIDENCE_DIR` |

- `DSH_WEB_LOG` 是隔离 DSH 启动日志的文件路径。脚本只在内存中提取本机带访问 token 的启动 URL，**不打印、不写入结果**；不要提交或转发原始日志。
- `GITBRAIN_URL` 是真实生产构建后的 GitBrain 页面地址（本次为 `http://127.0.0.1:4193`，用 `npm run build -w @gitbrain/web` 后 `npm run preview -w @gitbrain/web -- --host 127.0.0.1 --port 4193 --strictPort --bypass-lock` 启动）。
- `EVIDENCE_DIR` 是脱敏输出目录（脚本写入 `results.json` / `e3-results.json` 等和区域截图）。默认写入本目录下的 `evidence/`，不要把原始 token 日志或带个人路径的整页截图放进去。

使用前要已完成：新 `DSH_HOME`/专用 profile 安装本 tgz、启动官方 `@deepseek-ai/dsh-llm-mock-server@0.3.0-rc.4`（本次为 `127.0.0.1:54734`，DSH 子进程设置 `DEEPSEEK_BASE_URL=http://127.0.0.1:54734/v1` 与仅本地 mock 的 `DEEPSEEK_API_KEY`）、通过真实 DSH UI 创建合成会话，并启动 GitBrain 生产构建 preview。脚本不会启动/安装/修改 profile，也不访问当前用户的 53701 GUI 或 `desktop` profile。合成会话回答需匹配各脚本顶部的 `SENTENCE_A` / `SENTENCE_B`、`LONG_TEXT` 等常量；`verify-overlong.mjs` 需把官方 mock server 切到超长回答并另建一个会话。实现者本次的隔离命令和脱敏结果见工作区 `.work/member02/evidence/dsh-final/` 与实现报告（均不随包发布）。

更多功能说明由 locale 的 `meta.description` 与 `docs/DETAIL.*.md` 供插件管理页展示；`DETAIL` 按 DSH 当前详情契约只包含一张无文字功能插图。
