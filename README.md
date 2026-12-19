# GitBrain

**四人并行开发从 [M0 工程交接手册](docs/M0.md) 开始。** 产品范围见 [PRD v0.3](docs/GitBrain-PRD-v0.3.md)。初次安装后运行 `npm run test:m0`，按 [跨模块联调用例](tests/m0/handoff.test.ts) 接口开发。新模块使用 `@gitbrain/core/v1`，下方现有演示仍运行旧版接口。

同一套选区修改规则，两个可独立打包的宿主。当前是技术验证版，主要验证如何把选中的材料写进一份已有文稿。

## 启动

使用 Node.js 24 和 npm。在仓库根目录运行以下命令。

```sh
npm ci --ignore-scripts
npm run dev
```

打开 Vite 输出的本机地址。Windows 如果限制 PowerShell 脚本，可使用 `npm.cmd`。

1. 打开示例 PRD，默认选择第二段。也可以用鼠标拖选同一段内的短语。
2. 勾选一条或两条材料，点击「用选材填入」，手动调整文字。该按钮只按勾选顺序拼接示例文本。
3. 确认写入后查看新版本及其选材记录。导出 Markdown 只包含标题和正文。
4. 同时打开两个标签页，分别尝试修改同一版。后提交的页面会保留待复制的建议，并提示重新选择。重新选区会重置未提交的内容。

**数据范围**　Web 只有一份固定格式的示例稿。已确认版本保存在当前浏览器、当前站点的 IndexedDB 中，清除站点数据会删除历史。未提交改稿只在内存中，刷新即丢失。无模型调用、账号、云端同步或外部数据上传。请只用示例材料测试。

## 验证与构建

| 命令 | 内容 |
| --- | --- |
| `npm run test:m0` | 检查全仓类型，运行 M0 契约与联调用例，无需模型密钥 |
| `npm run check` | 单独检查核心的无 DOM 环境，再检查全仓类型、运行单元及宿主测试、构建两个应用 |
| `npm run test:e2e` | 重新构建 Web，临时在 127.0.0.1:4189 启动预览，用 Playwright 测试本机 Edge。已安装 Chrome 可将环境变量 GITBRAIN_BROWSER 设为 chrome |
| `npm run build -w @gitbrain/obsidian` | 输出插件到 apps/obsidian/dist |
| `npm run build -w @gitbrain/web` | 输出静态应用到 apps/web/dist |

## Obsidian 桌面插件原型

在测试用 Vault 中，将 `apps/obsidian/dist` 内的 `manifest.json` 和 `main.js` 放入 `.obsidian/plugins/gitbrain/`，重新加载并启用插件。在 Markdown 编辑视图选中文字，执行「GitBrain: 审阅选区改稿」。手填替换内容并确认，检查能否用编辑器撤销。取消不改正文。

只操作当前打开的编辑缓冲区，保存和撤销由 Obsidian 管理。插件未实现 Web 示例的选材和历史面板。仓库测试使用编辑器替身，真实客户端兼容性和最低版本仍需验证。

参见[架构决策与下一阶段](docs/architecture.md)。
