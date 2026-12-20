# 插件开发与架构适配指南

**首个验收目标**　从真实聊天里选一句话，带回 Web，核对来源并继续写作。02 负责 [dsh](dsh.md)，03 负责 [ChatGPT 网页](chatgpt.md)。两人用同一份样例联调，先验证最短路径，再评估是否值得在宿主里增加追问或回填。

## 先找到自己要补的部分

| 入口 | 现在可以复用 | 本轮要验证 |
| --- | --- | --- |
| [dsh](../../apps/dsh/selection.ts) | `dshCapture(read)` 把宿主回调包装成选文接口。当前接收标题和选文。 | 在可用版本找到授权入口，实现真实的 `read`。记录权限和会话切换行为，当前没有接通 RPC。 |
| [浏览器扩展](../../apps/browser-extension/) | [通用适配器](../../apps/browser-extension/adapters/generic.ts) 读取选文、标题和地址，[弹窗](../../apps/browser-extension/popup.ts) 预览并复制。 | 先在 ChatGPT 网页试装。复现站点差异后再补适配，并回归普通网页。官方 ChatGPT 应用另行评估。 |
| [Obsidian](../../apps/obsidian/src/main.ts) | 已有复制摘录命令和独立的选区改稿审阅原型。 | 作为编辑器宿主的参考。本轮不要求移植整套编辑器。 |

## 哪些能力已经共用

[五类接口](../../packages/core/src/v1/ports.ts)描述宿主可接入的能力。首轮摘录只需实现来源端，接收端沿用现有 Web。

| 接口 | 已有实现与范围 |
| --- | --- |
| `CapturePort` | `capture()` 返回选文快照或 `null`。各宿主负责授权、选区读取和失效检测。 |
| `WorkspaceBridge` | [PasteBridge](../../apps/web/src/features/bridge/PasteBridge.tsx) 在 Web 内实现工作区快照和导入。它是进程内接口，浏览器插件通过剪贴板交接。 |
| `EmbeddingPort` | [本地推理](../../packages/local-inference/src/) 支持批量编码。复用前确认宿主支持 Worker、WASM 和模型加载。 |
| `RetrievalPort` | [混合检索](../../packages/retrieval/src/) 只对传入的候选排序。没有本地权重时仍可用关键词。 |
| `SearchPort` | [服务端实现](../../packages/providers/src/web.ts) 判断模型能力、解析引用。实际联网随生成请求执行，插件端不保存模型密钥。 |

[运行时](../../packages/runtime/src/)可复用分支历史、任务取消、上下文编排和收束选材。画布、Tiptap 位置映射、草稿及版本存储仍依赖 Web。宿主的 DOM、权限和 RPC 留在应用目录里，公共类型保持无 DOM 依赖。

---

## 把一条选文送到 Web

**来源端**　用户主动摘录时重新读取当前选区，展示即将复制的内容。切换会话、选区为空或权限被拒时停止，不能沿用上一次结果。只取获准的选文、标题和可选来源地址。

**接收端**　用户在 Web 粘贴后，[PasteBridge](../../apps/web/src/features/bridge/PasteBridge.tsx) 调用 `unpack` 校验并预览。确认才调用 `transfer` 和 `importSelection`。首页新建话题，画布新建节点。取消不写入，导入不调用模型，也不回填宿主。

### 两端共用的最小样例

复制下面两行到 GitBrain。第一行是协议标识，第二行是单行 JSON。也可以在代码中把第二行的对象交给 [pack](../../packages/bridge/src/index.ts)，由它生成整段文本。

~~~text
GitBrain/1
{"version":1,"title":"例题","text":"解 x² = x，条件为 x > 0。"}
~~~

- **文本**　`text` 去除首尾空白后须非空，原始长度最多 32,000。`title` 必须是字符串，最多 300。长度按 JavaScript 字符串计。初次导入保留纯文本，记录跨段、代码和公式的格式差异。
- **地址**　可选 `url` 限 2,048，使用不带账号密码的 HTTP 或 HTTPS 地址。桥接层去掉查询串和片段。路径可能含会话标识，分享截图时仍须脱敏。
- **扩展字段**　校验只保留约定字段。确需携带消息定位时，先提[共享接口 PR](workflow.md)，附旧版兼容样例。没有可靠定位时只承诺保留快照。

### 如何证明已经接通

| 验证 | 合格证据 |
| --- | --- |
| 协议与导入 | 运行 `node --test tests/m0/bridge.test.ts` 和 `npm run test:e2e -- tests/capture.spec.ts`。记录通过、失败和跳过项。 |
| 真实宿主 | 用同一选文录下入口、预览、取消和确认。核对导入位置、来源、能否继续编辑，以及有没有复制多余内容。 |
| 下一步 | 对照手动复制的步骤与信息损失。提出一项最值得做的改进，列出所需权限和降级方式。若实机受阻，在[报告](testing.md)中分开写替代演示与阻塞证据。 |

> 以后若支持宿主内改稿，提交前需重新核对原文、位置和版本，另行确认写入。只有读取能力的宿主保留预览与复制。
