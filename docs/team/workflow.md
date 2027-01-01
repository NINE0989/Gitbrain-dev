# 分支管理与提交规范

**一个可以独立验收的功能，对应一个工作分支和一个合并请求（PR）。** 插件验证和视觉改动分开提交。即使宿主权限还在排查，首页优化也能先合并。

## 从哪里开始，合并到哪里

- **Web**　`main` 提供稳定版，`codex/m0-foundation` 用于集成。新功能从最新集成分支开始，通过 PR 交给负责人验收。负责人在下一轮集成前同步 `main` 上的文档和测试修正，阶段验证通过后再更新 `main`。
- **插件**　dsh、ChatGPT / Codex、Obsidian 各自维护长期分支。修改插件时从对应插件分支开工作分支，PR 也回到该插件分支。宿主依赖和安装包跟随插件发布。需要共享的修复单独提交到 Web 集成分支，并附回归用例。

| 负责人 | 建议工作分支 | 主要改动范围 |
| --- | --- | --- |
| [01　节点排布](layout.md) | `feat/node-layout` | `Board.tsx`、`canvas.css`，负责节点位置、尺寸和连线。 |
| [02　dsh](dsh.md) | `feat/dsh-plugin` | `apps/dsh/`，负责主面板和宿主模型接入。 |
| 02　首页 | `feat/homepage-ui` | `Topics.tsx`、首页样式和过渡。 |
| [03　ChatGPT](chatgpt.md) | `feat/chatgpt-plugin` | `apps/chatgpt/`，负责 MCP 服务与应用内 UI。 |
| [Obsidian](https://github.com/NINE0989/Gitbrain-dev/blob/feat/obsidian-plugin/apps/obsidian/README.md) | `feat/obsidian-plugin` | Obsidian 桌面端、示例库及实机验证。 |
| 03　编辑器 | `feat/editor-ui` | `icons.tsx`、划词弹窗和节点内反馈。 |
| 项目负责人 | `feat/convergence` | 收束与决策。协调共享接口和集成。 |

## 第一次开发与日常同步

以下以新的 Web 排布任务为例。先检查当前工作区，保留已有修改。创建其他功能时替换分支名。插件任务请同时替换起点与同步目标。

~~~sh
git status -sb
git fetch origin
git switch --no-track -c fix/outline-alignment origin/codex/m0-foundation
~~~

已创建分支时用 `git switch fix/outline-alignment` 切回。准备提 PR 前，在自己的功能分支提交完当前改动，再同步集成分支。

~~~sh
git fetch origin
git merge origin/codex/m0-foundation
~~~

有冲突时，和相关维护人核对两边意图。解决后暂存已处理的文件，执行 `git merge --continue`，重新测试。不要强推覆盖队友的提交。

> 例如，修复 Obsidian 白板时从 `origin/feat/obsidian-plugin` 创建工作分支，合回 `feat/obsidian-plugin`。保留三个插件分支及其发布引用。

---

## 从一次提交到合并

**提交格式**　`类型(范围): 一句话说明改动`。范围用模块名，说明写清行为变化。一个提交解决一个问题，相关测试可以一起提交。

| 类型 | 用途 | 示例 |
| --- | --- | --- |
| `feat` | 新能力 | `feat(dsh): 在主面板打开画布` |
| `fix` | 修复缺陷 | `fix(canvas): 折叠后连线跟随所属标题` |
| `style` | 视觉调整 | `style(home): 调整首页提示和光标间距` |
| `refactor` | 保持行为的重构 | `refactor(bridge): 提取地址校验` |
| `test` | 新增或修正测试 | `test(editor): 覆盖空选区和取消导入` |
| `docs` | 说明和报告 | `docs(chatgpt): 记录应用内全屏与回传验证` |
| `perf` | 性能改进 | `perf(canvas): 减少重复测量` |

### 提交前只选本次相关文件

以下命令假设已经在 `fix/outline-alignment`，且改动涉及这两个文件。按实际情况替换路径。核对暂存差异，避免提交密钥、私人聊天、模型权重、构建产物和无关文件。

~~~sh
git status -sb
git add -- apps/web/src/Board.tsx tests/outline.spec.ts
git diff --cached --check
git diff --cached
git commit -m "fix(canvas): 折叠后连线跟随所属标题"
git push -u origin fix/outline-alignment
~~~

第一次设置上游后，后续提交用 `git push`。按[测试清单](testing.md)复测并记录结果。提交 PR 时核对 **base** 为 Web 集成分支或对应插件分支，**compare** 为自己的工作分支。

### PR 说明可直接复制

~~~text
解决的问题与改动范围
复现和验收步骤 / 测试命令与结果 / 个人报告链接
界面前后对照或宿主演示 / 已知问题 / 未测项
关联的接口改动、依赖 PR 和需要共同评审的人
~~~

**协作边界**　修改 `main.tsx`、共享样式、根配置或锁文件前先沟通。调整 `core`、`runtime`、`bridge` 的公共接口时，先用小 PR 提交契约、兼容样例与测试，邀请受影响的同学评审。接口合入后，各功能分支再同步。负责人验收并合并，确认远端已合入后再清理工作分支。
