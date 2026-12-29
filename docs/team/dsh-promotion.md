# GitBrain × dsh　分开想，写在一起

**给已经用 dsh 写 PRD 的小组。** 一份需求里只想把「七天」说清楚，怎么保留讨论，又保证其他章节原封不动？在 GitBrain 里试一次，交给同伴看的就是改动前后那两行。

[查看海报原图](media/dsh-workspace/GitBrain.png) · [安装与移除](../../apps/dsh/README.md) · [实机记录](reports/member-02-workspace.md)

<img src="media/dsh-workspace/GitBrain.png" width="480" alt="GitBrain 与 dsh，分开想，写在一起。用校园夜班车案例展示分支和归并。">

## 安装指引

[打开预发布下载页](https://github.com/NINE0989/Gitbrain-dev/releases/tag/dsh-v0.3.3)。在 dsh「插件 → 添加插件」上方粘贴下行网址，保留内置安装源。核对名称、版本后安装并立即启用。使用真实模型可能计费。网络不便时可提前转发主 ZIP，完整解压后打开 Install.html。

    https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/dsh-dist/dsh-gitbrain.tgz

## 现场演示　先改一句

在装有 dsh 的 Windows 电脑上完整解压附加试用包 GitBrain-dsh-0.3.3-trial.zip，运行 `start.cmd`。演示使用本地预设回答，适合给全组展示相同的修改。改用 `start-live.cmd` 时需在独立 dsh 配置中设置模型，回复可能不同，生成可能计费。

| 操作 | 请观众检查 |
| --- | --- |
| 在 dsh 侧栏打开 GitBrain，输入「写一份试用条款，保留无障碍章节。」起稿完成后先保存为 v2。 | 试用条款与无障碍要求都可直接编辑。 |
| 划选「七天」，追问「如何计时？」，点「展开为节点」 | 解释有了自己的位置。母稿依然只写着「试用期为七天。」 |
| 在子节点点「归并」，先拒绝。再归并，核对差异后接受 | 拒绝时母稿不变。接受后只增加从首次启用起计满 168 小时的条件。「所有操作均可通过键盘完成。」还在。 |
| 保存，回到聊天，再次进入 GitBrain | 查看 v3。选中定稿，点「带回聊天」并核对目标会话。追加到已有草稿后停下，由演示者决定是否发送。 |

[归并审阅](media/dsh-workspace/merge-dark.png) · [接受后的正文](media/dsh-workspace/accepted-light.png) · [保留原聊天草稿](media/dsh-workspace/appended-dark.png)

## 让第一次试用有结果

1. **课前预览。** 在组内说明页放海报与离线演示页 `GitBrain.html`，用校园夜班车问题呈现分支、收束和带回草稿。想看操作的同学可在浏览器里放大实机截图。演示页不连接工作区。
2. **当场试用。** 计划请 3 个已有 dsh 的小组各选一名执笔人，用同一份虚构 PRD 完成上面的任务。先独立操作，卡住后再提示。区分安装受阻、找不到入口、无法生成、不敢接受、重开找不到原文。预设和真实模型分开记录。
3. **次日回访。** 邀请自愿试用者把自己的一条需求分成两种解法，选两份文稿，点「收束 → 合成新节点」，核对排版后新建。只问能否找回昨天的稿件、哪一步需要求助、是否愿意再用。只记录匿名计数、耗时区间与失败步骤，用户自行保管正文。插件不加埋点。

**判断标准**　按尝试人数记录独立完成首改的人数。分别记录启动至可用、按 Enter 至首段可见的时间和重开成功次数。目标为 3 人中至少 2 人在 5 分钟内独立完成，3 人均能重开。出现覆盖原文、串项目或意外发送，立即暂停试用并复现。未达标时先修失败最多的一步再测。以上为试用计划，目前只有本机实测。

## 物料复现

按[插件说明](../../apps/dsh/README.md#源码复现)运行构建和深色宿主验证，再执行 `node apps/dsh/promo/build.mjs`。输出的单文件演示页与长图在 `apps/dsh/dist/promo/`。演示页随窗口调整，支持用键盘操作。两条 PR 合入后再构建即可得到图中的新版首页。

## 维护固定安装地址

新版以 `dsh-vX.Y.Z` 独立预发布。先完成宿主实测，再上传带版本的 TGZ、两个 ZIP 与 SHA256SUMS.txt。保持仓库本地 Git 身份为 GitHub 昵称及 noreply 邮箱。发布人员在构建同一 TGZ 的工作树根目录执行以下两步。

```sh
node apps/dsh/publish-channel.mjs --check
node apps/dsh/publish-channel.mjs --publish
```

脚本校验公开附件摘要，单次提交同时更新 `dsh-dist` 的安装包和 `latest.json`，拒绝回退或覆盖同一版本。该分支独立于团队 Web 和其他插件。单独上传 GitHub Release 不会切换固定地址。CDN 可能缓存几分钟，升级提醒里提供版本专属安装链接。旧版保持独立可下载。

使用 `node apps/dsh/verify.mjs --live --test-updates` 在隔离宿主内模拟新版、断网和忽略提醒。对外发布后用以下命令验证真实地址、安装包 SHA-512、版本检查、卸载与重装。

```sh
node apps/dsh/install-check.mjs --reinstall --url=https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/dsh-dist/dsh-gitbrain.tgz
```
