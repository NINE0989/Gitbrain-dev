# C　Web 版本与草稿适配

M1 在这里实现绑定到单篇文稿的 ReviewPort、DocumentHost 和 DraftStore。内存参考实现见 [host.ts](../../../../packages/fixtures/src/host.ts)。使用独立 IndexedDB 库或明确迁移版本，保留旧演示数据，禁止用解析示例标题的方式导入一般文稿。

同一事务中读取当前版本、已审阅提案、有效材料与回执，再校验和追加。不得让客户端通过提交操作附带新正文。草稿按会话隔离，旧序号不能清除新内容。
