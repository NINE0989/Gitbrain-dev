# GitBrain 在 dsh 中的运行方式

这是独立的交互原型。无需安装即可打开上一级的 `index.html`。如果需要复现宿主联调，使用下面的临时 Web 配置。正式使用前需要另做真实存储、授权和模型服务。

## 原生接入

- 插件使用 dsh 的侧栏标签和会话扩展点。页面与浏览器演示共用编辑逻辑。React 挂载到独立的 Shadow DOM 中，尺寸取决于侧栏宽度。
- 0.3.0-rc.1 提供 `conversation.chat.selection-actions`。仅在用户按下「摘到笔记」后读取选文，先预览再放进候选区。此项只做过桌面程序接口核对和注册检查，未用真实桌面会话验证。
- `conversation.chat.assistant-actions` 为回答下方的兼容入口，打开粘贴预览。没有拉取整条回答或历史消息。Web 0.2.1-rc.3 联调未配置模型，没有生成真实回合来检查这两个按钮。
- 「带回会话」只追加已确认的净稿，保留原输入。操作使用 `requestDraftInitialization` 的 append 选项，不调用发送。宿主返回不可用时可手工复制。
- 每个挂载实例只在内存里保存内容。刷新、关掉标签或终止宿主都会失去这次试写。切勿在这里保存唯一一份作业。独立网页版使用浏览器存储。

## 复现隔离联调

已用 Node 24 和本机 dsh CLI 0.2.1-rc.3 在新建的临时目录中运行。以下均在独立测试环境操作，无需登录。新建空工作目录，将当前进程的 `DSH_HOME` 指向另一个全新目录。不要使用日常 desktop 配置。

1. 在仓库根目录依次运行 `node build.mjs` 和 `node dsh-adapter/build.mjs`。分支也已附带构建好的 `package/`。
2. 在空工作目录执行 `dsh --profile web --help` 初始化临时 Web profile。将构建好的目录复制到临时 `DSH_HOME/profiles/web/node_modules/dsh-gitbrain-prototype`。插件的 `package.json` 应直接位于此目录下。
3. 仅编辑临时 Web profile 的 `package.json`。在 `dependencies` 中加入 `"dsh-gitbrain-prototype": "file:指向构建目录的绝对路径"`，在原有 `dsh.profile.bundles` 数组末尾追加包名 `"dsh-gitbrain-prototype"`。直接把绝对路径当作数组项会在该版本被跳过。
4. 在同一个终端运行 `dsh --profile web --no-open --host 127.0.0.1 --port 0`。用程序显示的本机地址打开页面，勿分享含登录信息的地址。新会话右上角打开右侧边栏，选择 GitBrain。查看本稿问题，摘句并写入。可先在 dsh 输入框打一行占位文字，确认带回净稿后原行仍在。
5. 结束测试时停止这个临时进程。重新构建后应重新复制包并重启隔离实例。生成目录不手工编辑。

`node dsh-adapter/build.mjs --check` 检查产物一致性、注册和清理回调。真实 Web 侧栏验证结果见根目录说明。

依据为本机同版本的 `dsh-client-ui-sidebar-files/lib/client.js` 与 `dsh-client-ui-sidebar-right/lib/types/client/tab-registry.d.ts`。公开参考包括[右侧栏席位](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-sidebar-right/README.zh.md)、[客户端模块](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/modules/README.zh.md)与[组合包清单](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/util/package-manifest/README.zh.md)。主干文档可能与预发布版不同。
