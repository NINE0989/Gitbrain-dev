# GitBrain · 对话画布

[**直接体验**](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/9f4d81e8bd618fe94bde9e3abb829287fa532f23/index.html)　·　[看一遍操作录像](preview/walkthrough.webm)　·　[下载离线示例](https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/9f4d81e8bd618fe94bde9e3abb829287fa532f23/index.html)　·　[安装 dsh 插件](#安装到-dsh)

一段讨论里可能有好几种解释，最后你只想留下其中两句。在 GitBrain，你可以从一句话继续追问，把不同答案放在一起，选中有用的部分写成笔记。以后想知道这段话怎么来的，点「来历」就能回看。

[![点击体验，从蓝天问到日落](preview/cover.png)](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/9f4d81e8bd618fe94bde9e3abb829287fa532f23/index.html)

## 第一次先试这三步

1. 打开示例，点「那为什么日落又变红了？」。同一个问题从白天和傍晚两个角度展开，最后汇成一句结论。
2. 保持右侧结论选中。点一条通向它的实线，再点输入框里的「带上」。这次提问会少带一条路径上的内容。点虚线可以接回，已写下的正文仍然保留。
3. 按住 Shift 点选两个标题，或从空白处拖框选中想留下的段落。点「合写」，双击草稿改成自己的话，再点「定稿」。原来的回答仍在。

![蓝天与日落两条路径汇成一个结论](preview/branches.png)

网页体验通过第三方 HTMLPreview 打开，适合试用公开示例。示例分支预先写好，没有接入模型，刷新会重置。需要离线使用时下载 index.html，双击即可。私密内容请在本机处理，关闭前用「另存为」选好非 C 盘位置。

## 安装到 dsh

验证环境为 Windows、DeepSeek Harness **0.3.0-rc.1** 自带的 Web 客户端。请先确认版本和本机可写的 D 盘。插件以本机账户权限运行，请核对来源。建议一次启用一种 GitBrain 插件。已有同名旧版时，先备份笔记再卸载旧版。

1. 进入「插件 → 添加插件」，在输入框中粘贴下面的整行地址，点「安装 → 立即启用」。

```
https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/6a9f000ffbe653013d8dd9ced55eeb15c92d5781/dist/dsh-gitbrain-canvas-0.1.1.tgz
```

2. 在 dsh 对话输入框旁点「画布」。也可以从已有回答或选中的文字点「放到画布」，确认要保留的片段。
3. 右上角 **×** 返回原对话。想彻底停用时，在「插件 → 已安装」里关闭 dsh-gitbrain-canvas。

如果下载失败，可让同伴传来[同一个安装包](https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/6a9f000ffbe653013d8dd9ced55eeb15c92d5781/dist/dsh-gitbrain-canvas-0.1.1.tgz)，在同一输入框填入你电脑上这个 .tgz 文件的完整路径，无需解压。仓库主页没有指向具体安装包。[dsh 插件管理说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-plugin-manager/README.zh.md)

<details>
<summary>核对版本和文件</summary>

画布版 0.1.1，安装包 SHA-256 为 `522b7dcf500fce396b8d95298b2b957b30848df3413d919b5d24bff41f71c590`。

![dsh 中的画布入口，输入框已填入一个待提问的例子](preview/start-real.png)
</details>

## 让 AI 根据内容组织笔记

直接提问即可，无需先选模板。比如在一次方案讨论后，选中两段互相矛盾的发言，输入下面这句话。

> 找出哪些决定已经改变，哪些条件还有效。把仍有争议的点分开，最后写一句可以发到群里的结论。没有证据的地方留作待确认。

点箭头后可查看完整请求。选好模型，点「发送给模型」才会调用 dsh 中的模型，可能产生费用。模型可以给出节点的数量、角色、属性名、内容、推导关系和分组。插件负责检查引用、安排位置并保留修改记录。简单回答可能只有一条。想补充时，选中原笔记说「给这条加一个反例」，再决定是否补回去。

- **只追问一句**。点段落或划选文字，检查「带上」里的内容。拖出一条新线可把上一条笔记接入下一步。箭头表示推导的方向，单纯挪近或成组不会共享上下文。其他路径仍可能引用同一条内容。
- **修改和回看**。双击改字，点「来历」看当时用过的原文和旧版本。用「更新笔记」确认替换内容。断线只会改变后续取材，已经发给模型的文字无法撤回。
- **整理和找回**。空格拖动平移，滚轮缩放，F 看全图，Ctrl K 搜索，Ctrl Z 撤销。输入 / 可以按时间或类别整理。合写与拆分在本机完成，想要提炼或改写可以直接描述给模型。
- **发回聊天**。选中笔记后在「…」里点「带回对话」。确认后只追加到 dsh 草稿，保留原输入。由你按发送。此后 dsh 按原会话的历史和工具权限处理。

## 工作区和数据

左上角画布名 → 工作区 → 更改目录。默认按会话保存到 `D:\GitBrain\Notes`，配置留在 `D:\GitBrain`。可选择本机非 C 盘的空目录或以前用过的画布目录。换目录会打开那里的记录，原目录保持原样。想跨会话接着写，先在「工作区」点「保留副本」，再从另一会话的工作区打开它。

自动保存要求本机 dsh 所有者权限、可写 D 盘和支持硬链接的固定磁盘，如 NTFS。目录不可用、其他窗口先保存或单份记录超过 12 MiB 时会提示，建议先另存备份。插件不会自动转存 C 盘。手动另存时系统选择器由你指定位置。文件包含正文、草稿和出处，未加密，请勿同步到公共仓库。dsh 自身的聊天记录、日志和模型服务另行管理。

## 交付范围和复验

本分支是个人交互尝试。[另一种笔记方式](https://github.com/NINE0989/Gitbrain-dev/tree/codex/notebook-prototype)和[研究与功能稿](https://github.com/NINE0989/Gitbrain-dev/blob/2cb1f98f51d3185ed302d16958bfd7acb1a44ca9/research/04-prd.md)独立保存。

模型单次可建议 1–12 个节点，各有 1–12 个属性。名称和关系由模型生成，展示支持文字、引用、待办、小标题和公式文本。模型输出只能添加草稿，不能运行代码、调用工具或静默覆盖已有笔记。普通文本回答可以保留为一条草稿，结构错误时不应用整张图。无模型时可以写笔记或粘贴回答。这里提供本机个人工作区，暂不含云同步和多人实时编辑。

在 Node 24 和 Chrome 下从仓库根目录复验。源码在 src，build.mjs 同时生成单文件网页和 package 里的插件。最后一条浏览器测试需要可解析的 Playwright，或把环境变量 PLAYWRIGHT_MODULE 指向本机 Playwright 包目录。

```sh
node build.mjs --check
node checks/graph.test.mjs
node checks/graph-ai.test.mjs
node checks/workspace.mjs
node checks/interaction.mjs
node checks/interaction.mjs --light
```

用 `node build.mjs` 重新生成后可用 `npm pack ./package --ignore-scripts --pack-destination dist` 打包。

宿主测试只应在隔离的 dsh Web 配置和空白会话进行，并先切换到独立的非 C 盘测试目录。设置 GITBRAIN_TEST_LOG 指向仅本人可读的本机启动日志，运行 `node checks/interaction.mjs --dsh`。测试会写入合成笔记、修改测试草稿和保留副本。不要分享含访问凭证的日志。模型通信测试另用了隔离测试适配器，未随安装包发布。没有使用真实付费模型验证答案质量。
