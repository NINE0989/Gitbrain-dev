<h1 align="center"><img src="apps/web/public/gitbrain.svg" width="34" alt=""> GitBrain</h1>

<p align="center"><strong>从一句话，展开思路。</strong></p>
<p align="center">在原文旁追问，把不同观点放在一起读，再把自己的判断写回文稿。</p>
<p align="center">
  <a href="#启动">本机体验</a> ·
  <a href="#核心功能">核心功能</a> ·
  <a href="docs/web-guide.md">使用指南</a> ·
  <a href="#插件">插件</a> ·
  <a href="docs/team/README.md">参与开发</a>
</p>

[![点击打开 GitBrain 产品演示《两杯之间》](docs/media/two-cups.jpg)](https://github.com/NINE0989/Gitbrain-dev/raw/refs/heads/main/docs/media/two-cups.mp4)

**[▶ 完整演示《两杯之间》](docs/media/two-cups.mp4)**　02:26 · 720p · 9.75 MB　[下载 MP4](https://github.com/NINE0989/Gitbrain-dev/raw/refs/heads/main/docs/media/two-cups.mp4) · [章节与示例来源](docs/demo.md)

画里的天使为什么拿着两只杯子？从这个问题出发，我们对照几幅画，沿着水流寻找线索，最后写成一篇带插图和出处的读书笔记。

<details>
<summary>预览片段 · 保留原来的标题，只改开头一段</summary>

[![点击两次分别关闭标题的删除与新增，再接受正文改动](docs/media/review-preview.gif)](docs/media/two-cups.mp4)

</details>

## 启动

安装 Node.js 24 和 npm，在仓库根目录运行以下命令。

```sh
npm ci --ignore-scripts
npm run dev
```

打开终端显示的本机地址。Windows 如果限制 PowerShell 脚本，可用 `npm.cmd`。

- **直接试用**　打开侧边栏的「示例文稿 → GitBrain 产品方案」，或在地址末尾加 `/#demo`。无需密钥就能编辑正文、手写收束、审阅差异和导出。这份内置示例与影片中的[六节点读书笔记](docs/demo.md#体验片中的画布)分开提供。
- **使用 AI**　在「设置 → 模型配置」中填写模型和密钥，测试连接后即可提问。模型服务可能收费，详见[配置与数据范围](docs/web-guide.md#本机模型与上下文)。

## 核心功能

### 发散 · 从原句展开分支

选中「两只杯子」，按 Enter 就能请模型结合上下文解释。也可以自己写下问题，比如「只描述水流，你会用哪个动词？」

收起浮窗继续阅读，回答仍在生成。点高亮可重开整段问答。

![在可编辑的 Markdown 正文中划选「两只杯子」，旁边的浮窗保留了追问和回答](docs/media/selection.jpg)

<details>
<summary>查看展开后的六节点画布</summary>

点「展开为节点」，问答会成为右侧可独立编辑的文稿。连线指回原句，标题概览可以帮你在长文之间定位。

![左侧是阅读起点，右侧分支分别记录不同图版、解释与成稿](docs/media/canvas.jpg)

</details>

### 收束 · 比较原文，逐处决定怎么改

按住 Ctrl 或 ⌘ 点选节点，进入「并排阅读」。从各栏选取原句，点「写下结论」。也可以在子节点点「归并」写回上一级，或在父节点点「吸纳」整理下级分支。

![并排阅读两张牌的图版与说明，拖动中间分隔线可调整栏宽](docs/media/compare.jpg)

原文中直接显示修改建议。点红色「−」保留原文，点绿色「＋」放弃新增。比如只想改开头，就把标题的一删一增都关掉。接受后更新目标草稿，来源节点仍然保留。

![随笔的标题与开头在原节点内分别标出删除和新增，可独立开关或编辑](docs/media/review.jpg)

<details>
<summary>查看一段结论的两处来源</summary>

点结论下的「来源」，沿连线核对两段高亮原文，按 Esc 返回。

![来源连线把结论分别指向「节制」和「艺术」两段选文](docs/media/sources.jpg)

</details>

### 关联 · 把不同话题里的两段话连起来

划选一段话，点「关联」，再到另一篇文稿选取对应原文。建立双链后，打开侧边栏的「知识图谱」，可以在话题和知识点之间切换，从连线回到两端原文。

![知识图谱展示当前话题与其他笔记的关联，右侧可以查看双链两端](docs/media/graph.jpg)

**保存与导出**　正文支持 Markdown、公式、表格和插图。用 Ctrl 或 ⌘ + S 保存版本，可导出单个 Markdown 文件或带图片目录的压缩包。版本、分支和双链保存在当前浏览器站点，换设备或清除站点数据前请先导出需要的文稿。

## 本机模型与上下文

划词追问会结合当前草稿、相关段落和近期问答。默认可用关键词检索，运行 `npm run model:install` 后刷新开发页面，可启用本地中文语义检索。启用生成时，相关内容会发送给所配置的模型服务。

密钥请通过设置页或根目录 `.env.local` 配置，勿提交到仓库。纯静态部署不提供本机模型接口。[模型配置与故障排查](docs/web-guide.md#本机模型与上下文) · [联网与引用](docs/convergence.md#联网与引用)

## 插件

`main` 提供 Web 版。三个宿主的安装包、依赖与验证说明各自在独立分支维护，使用 Web 版无需安装插件。

| 宿主 | 能体验什么 | 安装与验证 |
| --- | --- | --- |
| dsh | 在宿主工作区展开分支，把结论带回会话 | [dsh 插件](https://github.com/NINE0989/Gitbrain-dev/blob/feat/dsh-plugin/apps/dsh/README.md) |
| ChatGPT / Codex | 用 MCP 工具打开内联画布，各端接入方式见说明 | [应用内画布](https://github.com/NINE0989/Gitbrain-dev/blob/feat/chatgpt-plugin/apps/chatgpt/README.md) |
| Obsidian | 在桌面端结合 Markdown、白板与内部链接探索笔记 | [Obsidian 插件](https://github.com/NINE0989/Gitbrain-dev/blob/feat/obsidian-plugin/apps/obsidian/README.md) |

## 开发与验证

- [Web 数据流](docs/team/architecture.md) · [编辑器](apps/web/src/features/document/README.md) · [划词与分支](docs/exploration.md) · [收束与检索](docs/convergence.md)
- [团队交接](docs/team/README.md) · [分支管理](docs/team/workflow.md) · [插件适配](docs/team/plugins.md) · [测试报告模板](docs/team/testing.md)
- [PRD v0.3](docs/GitBrain-PRD-v0.3.md) · [初始架构决策](docs/architecture.md) · [M0 契约](docs/M0.md) · [联调用例](tests/m0/handoff.test.ts)

运行 `npm run check` 检查类型、测试和构建。运行 `npm run test:e2e` 做浏览器回归，默认使用本机 Edge。[更多构建命令](docs/web-guide.md#验证与构建)
