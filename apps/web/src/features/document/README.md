# A　正文与审阅

入口由 A 维护。M1 从 `@gitbrain/fixtures` 取 prdCase 和 reviewHarness，先在这里实现正文、选区和可收起的审阅侧栏。选区传段 ID 与段内 UTF-16 偏移，调用 targetFor。侧栏收起不要执行 discard。

接收 B 的 ContextSnapshot 和 D 的 Candidate，向 C 的 ReviewPort 暂存提案。手改调用 revise 再 stage，确认只提交 Confirm。遇到冲突保留文字供复制。不要在确认时重新按当前勾选项构造来源。

联调样例见 [handoff.test.ts](../../../../../tests/m0/handoff.test.ts)。
