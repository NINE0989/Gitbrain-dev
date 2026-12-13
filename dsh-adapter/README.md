# GitBrain 笔记版 0.6.0

[先试一次更新笔记](https://htmlpreview.github.io/?https://github.com/NINE0989/Gitbrain-dev/blob/3ca3e0ef99787b905fc012b5ca8666fc5995f2cc/preview/first-try.html) · [下载插件包](https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/3ca3e0ef99787b905fc012b5ca8666fc5995f2cc/dsh-adapter/dist/dsh-gitbrain-prototype-0.6.0.tgz)

## 安装与退出

验证环境为 Windows 的 DeepSeek Harness 0.3.0-rc.1 自带 Web 客户端和独立测试配置。请先核对版本。已安装旧版时先备份、停用、卸载。打开「插件 → 添加插件」，粘贴下面一整行，点「安装 → 立即启用」。

~~~
https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/3ca3e0ef99787b905fc012b5ca8666fc5995f2cc/dsh-adapter/dist/dsh-gitbrain-prototype-0.6.0.tgz
~~~

若无法在线下载，将 tgz 传给同伴，对方在同一输入框粘贴其电脑上文件的完整路径，不用解压。仓库首页和分支页不能当作此插件的包地址。只安装可信代码。[dsh 插件管理说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-plugin-manager/README.zh.md)

点右上角 × 关闭笔记。要停用，到「插件 → 已安装」关闭 dsh-gitbrain-prototype。进入详情可卸载。

## 用一段真实对话试试

1. 在回答下点「摘到笔记」。较长的回答可先挑一句。也能选中一段文字再摘录。直接输入正文，回车另起一段。
2. 又改主意时，从新回答选择「更新已有内容」，检查被替换的一段，再「保存修改」。可以查看出处或撤销。整条回答有时可跳回原答，选区仅保留文字。
3. 要合并两处回答，分别收藏原句，点「整理」，勾选后「合成一段」。此处先拼接，检查或改写后再接受。另选「请 dsh 起草」才会准备模型问题。
4. 右上角「…」可以复制正文，查看历史，切换到并排视图或分享。放入 dsh 草稿要再次确认，保留原有输入。发送由你决定。dsh 可能按任务执行你发出的内容，别把私密资料或操作指令当测试文本。
5. 默认在本窗口的当前会话中暂存。关闭前选「… → 在本机保留副本」。下次打开「笔记 → 本机副本」可以继续写。副本保留当时的版本，不会跟随修改。使用同一设备和浏览器配置的人可能访问。副本需单独删除。重要资料在「保存与恢复」另存文件，清理网站数据、地址变化或换电脑时用文件恢复。副本和文件含来源与历史，排除未确认提案，别公开分享。

## 复验

仓库根目录运行 node build.mjs --check 与 node dsh-adapter/build.mjs --check。设置 PLAYWRIGHT_MODULE 为 Playwright 的模块路径，GITBRAIN_TEST_LOG 指向仅本机可读的隔离 dsh Web 空会话启动日志。运行 node checks/dsh.mjs 及 node checks/dsh.mjs --light。不要公开含访问凭证的日志。该检查使用合成文本，不验证付费推理、身份或云端同步。安装包 SHA256 为 1445466df7917b0a3b3e28bec9c8297fd8563fec7e6fcc511a6fe3e691c0f343。
