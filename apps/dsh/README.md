# DSH 摘录适配器

[bundle/](bundle/) 是当前正式可安装的 DSH `0.3.0-rc.4` 本地插件，包名 `dsh-gitbrain-capture`，版本 `0.1.0`；已构建的安装包在 [release/dsh-gitbrain-capture-0.1.0.tgz](release/dsh-gitbrain-capture-0.1.0.tgz)。它不是已发布到商店的条目，也没有真实模型或真实用户试用结论。

- **安装与使用**：[bundle/README.md](bundle/README.md) 说明环境前提、本地目录/tgz 安装、启用/停用/卸载、核对界面、失败恢复、权限裁剪、已知限制与故障排查。`bundle/docs/DETAIL*.md` 是插件管理页用的单图详情文档。
- **实际能力**：浏览器端注册到官方 `conversation.chat.selection-actions` 和 `shell.overlay`；用户选中聊天文字后点“摘到 GitBrain”，只读取一次当前选区，冻结 `{sessionId, title, text}` 快照到内存，核对后用 `@gitbrain/bridge` 的 `pack` 写 `GitBrain/1` 剪贴板。Host 入口是无操作的 `export function apply() {}`，没有 RPC、会话日志读取、存储迁移或模型调用。
- **明确不承诺**：没有消息位置、URL、消息 ID、跳回原消息或格式保真；不会自动打开 GitBrain、自动发送、回填聊天草稿或修改聊天；安装本身不删除或改写 GitBrain 中已导入的内容。
- **共享入口**：[selection.ts](selection.ts) 保留 `dshCapture(read)`，把宿主提供的已授权选文读取回调经 `@gitbrain/bridge` 的 `selection` 规范化为 `CapturePort`。它是共享适配入口和单测路径；正式浏览器 bundle 在其自有源码中使用同一 `@gitbrain/bridge` 语义，不依赖 Node/fs/RPC。
- **验证**：`node --test tests/dsh-*.test.ts` 覆盖协议/边界、bundle 形状、可复现构建和资源校验；真实宿主脚本在 `bundle/tests/verify-*.mjs`，需隔离 `DSH_HOME`、专用 profile、独立端口与官方 mock 模型，不能由默认 `npm test` 替代。实现者的脱敏实机结果、截图与 SHA256 记录在工作区 `.work/member02/evidence/dsh-final/` 和 `.work/member02/dsh-implementation-report.md`（不随包发布）。

早期规划见[任务 02](../../docs/team/dsh.md)与 [M0 手册](../../docs/M0.md)；与本文件冲突时，以当前 bundle 的 README、真实源码与本次实机证据为准。
