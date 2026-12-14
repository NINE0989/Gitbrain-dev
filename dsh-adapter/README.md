# GitBrain 笔记版 0.7.1

[先试一次更新笔记](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/3ca3e0ef99787b905fc012b5ca8666fc5995f2cc/preview/first-try.html) · [下载插件包](https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/dba8fe0c181c665e6fa89eedc9f1728f1f9ebd8d/dsh-adapter/dist/dsh-gitbrain-prototype-0.7.1.tgz)

## 安装与退出

验证环境为 Windows 的 DeepSeek Harness 0.3.0-rc.1 自带 Web 客户端和独立测试配置。请先核对版本。旧版浏览器数据不会自动迁移。请在停用、卸载旧版前先将需要的笔记备份为私有包，安装新版后在「保存与恢复」中导入。打开「插件 → 添加插件」，粘贴下面一整行，点「安装 → 立即启用」。

~~~
https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/dba8fe0c181c665e6fa89eedc9f1728f1f9ebd8d/dsh-adapter/dist/dsh-gitbrain-prototype-0.7.1.tgz
~~~

若无法在线下载，将 tgz 传给同伴，对方在同一输入框粘贴其电脑上文件的完整路径，不用解压。仓库首页和分支页不能当作此插件的包地址。只安装可信代码。[dsh 插件管理说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-plugin-manager/README.zh.md)

点右上角 × 关闭笔记。要停用，到「插件 → 已安装」关闭 dsh-gitbrain-prototype。进入详情可卸载。

## 用一段真实对话试试

1. 在回答下点「摘到笔记」。较长的回答可先挑一句。也能选中一段文字再摘录。直接输入正文，回车另起一段。
2. 又改主意时，从新回答选择「更新已有内容」，检查被替换的一段，再「保存修改」。可以查看出处或撤销。整条回答有时可跳回原答，选区仅保留文字。
3. 要合并两处回答，分别收藏原句，点「整理」，勾选后「合成一段」。此处先拼接，检查或改写后再接受。另选「请 dsh 起草」才会准备模型问题。
4. 右上角「…」可以复制正文，查看历史，切换到并排视图或分享。放入 dsh 草稿要再次确认，保留原有输入。发送由你决定。dsh 可能按任务执行你发出的内容，别把私密资料或操作指令当测试文本。
5. 笔记按对话自动保存。想在其他会话继续写，选「… → 在本机保留副本」，在目标会话里打开「笔记 → 本机副本」。副本和导出的私有包都保留当时的正文、历史与出处，不含未确认的提案。默认工作区仅供本人使用，访问该目录的人也能看到其中的内容。

## 工作区

打开「… → 保存与恢复 → 工作区目录」，可在 D 盘或其他非系统固定盘上选一个空目录，也能切回此前的笔记版目录。默认目录为 D:/GitBrain/Notebook，配置保存在 D:/GitBrain/Classic。切换会打开目标目录中对应对话的内容，原目录保留。笔记版与画布版请使用不同目录。请在旧版或其他设备另存文件时自行选择非系统盘位置。

当前实现要求 Windows、可写的 D 盘与支持硬链接的本地文件系统，例如 NTFS。登录用户需拥有本机 dsh 工作区的所有者权限。自动保存失败、目录不可用或者其他窗口先写入时，请先另存备份。插件不会自动改用 C 盘。关闭前确认未完成的摘录已经保存到笔记。

## 复验

仓库根目录运行 node build.mjs --check、node dsh-adapter/build.mjs --check 和 node checks/workspace.mjs。设置 PLAYWRIGHT_MODULE 为 Playwright 的模块路径，GITBRAIN_TEST_LOG 指向仅本机可读的隔离 dsh Web 空会话启动日志。在全新的隔离配置里运行 node checks/dsh.mjs。复跑或使用 --light 时可设置 GITBRAIN_TEST_DIRECTORY 指向 D 盘一个全新测试目录，以便同时验证目录切换与 C 盘拒绝。不要公开含访问凭证的日志。该检查使用合成文本，不验证付费推理、身份或云端同步。安装包 SHA256 为 50ecadfbc20e71ca675c2556c289ee7e0d49d3c557c7e1ff42fdeed1ad875fc3。
