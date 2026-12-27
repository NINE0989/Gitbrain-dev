# 西方神秘学｜两杯之间

先用手指沿着水流走一遍。水落进另一只杯子、流向池塘，还是碰上了火？这组读书笔记从一处图像细节出发，比较两位作者对塔罗第十四号牌的解释。

## 启动示例

使用 Node.js 24，在仓库根目录执行以下命令。已经安装依赖时可跳过第一行。

```sh
npm ci --ignore-scripts
npm run dev -w @gitbrain/web -- --host 127.0.0.1 --port 5173 --strictPort
```

服务启动后，打开下方链接。使用其他端口时，请把链接中的 5173 换成你的端口。生产构建也包含 `/arcana.html`。普通首页不会写入示例数据，进入示例后会在当前浏览器的本机存储中新增六个话题。需要与个人话题完全分开时，可用独立浏览器配置或无痕窗口。

[打开完整画布](http://127.0.0.1:5173/arcana.html) · [并排看牌图](http://127.0.0.1:5173/arcana.html?view=cards) · [读最终随笔](http://127.0.0.1:5173/arcana.html?view=write)

## 三分钟体验

1. 在[主画布](http://127.0.0.1:5173/arcana.html)悬停「韦特｜节制」，看母节点的「生命的精华」和实线一起变蓝。点引用可回到原句。[随笔的虚线](http://127.0.0.1:5173/arcana.html?view=dash)没有唯一的原词，段落各自记录取材。
2. [打开三轮追问](http://127.0.0.1:5173/arcana.html?view=branch)，点左箭头回看「韦特有没有说，一杯是水，一杯是酒？」。在画布悬停划词，可以换标色、底色、直线和波浪线。
3. [比较两种解释](http://127.0.0.1:5173/arcana.html?view=compare)。左右各划选一句，点「摘取选文」。写下自己的判断，选择记为决策、预览写入新节点或追加到原有节点。[预填的写入预览](http://127.0.0.1:5173/arcana.html?view=review)停在确认前。
4. [打开本段来源](http://127.0.0.1:5173/arcana.html?view=sources)。第一段有两份来源，可查看原文后返回原段。第三段是[参考材料](http://127.0.0.1:5173/arcana.html?view=reference)，第四段是[改写待核对](http://127.0.0.1:5173/arcana.html?view=pending)。点击没有来源的正文段落，可手动补充来源。
5. 从[话题图谱](http://127.0.0.1:5173/arcana.html?view=graph)切到[知识点图谱](http://127.0.0.1:5173/arcana.html?view=points)。虚线指向已改写的占星旧笔记「凡有双杯，必指射手」。这是故意保留的错误推断，供核对练习。

## 其他入口

| 功能 | 试一试 |
|---|---|
| [多选](http://127.0.0.1:5173/arcana.html?view=multi) | 拖动两个预选节点。按 Esc 清空选择，Shift 点选或从空白处框选。空格拖动画布，双击卡片边缘恢复宽度。 |
| [探索路线图](http://127.0.0.1:5173/arcana.html?view=map) | 点标题定位。打开「自动排布」可恢复手动移动过的分支位置。 |
| [收束](http://127.0.0.1:5173/arcana.html?view=converge) | 两条分支已选好，可手写。母节点「吸纳」、子节点「归并」及新的 AI 生成均需配置模型。 |
| [差异审阅](http://127.0.0.1:5173/arcana.html?view=diff) | 预填一段手写改稿。点红色减号保留原文、绿色加号放弃新增，或拒绝退出。 |
| [决策记录](http://127.0.0.1:5173/arcana.html?view=decision) | 展开「来源与修订记录」，比较两次选题决定，可修订或撤回。 |
| [专注写作](http://127.0.0.1:5173/arcana.html?view=write) | 在随笔中划选新句可追问，点击已有标记可读预置答复。 |
| [查找](http://127.0.0.1:5173/arcana.html?view=find) · [话题索引](http://127.0.0.1:5173/arcana.html?view=index) | 搜索「射手座」定位节点；在正文划选后点「关联」可添加双链。 |
| [版本历史](http://127.0.0.1:5173/arcana.html?view=history) · [已删除节点](http://127.0.0.1:5173/arcana.html?view=trash) | 回看开头的两个版本，尝试恢复「撤下的开头」。 |
| [节制](http://127.0.0.1:5173/arcana.html?view=card) · [星星](http://127.0.0.1:5173/arcana.html?view=star) | 切换 Markdown 源码、保存版本，导出当前节点为内嵌图片的 Markdown 或含图片目录的 ZIP。 |

## 五个延伸话题

[美德图像](http://127.0.0.1:5173/arcana.html?view=virtue) · [炼金术](http://127.0.0.1:5173/arcana.html?view=alc) · [占星术](http://127.0.0.1:5173/arcana.html?view=zodiac) · [卡巴拉](http://127.0.0.1:5173/arcana.html?view=tree) · [图版档案](http://127.0.0.1:5173/arcana.html?view=folio)

## 使用与出处

这些入口使用本机的 GitBrain 预览服务。首次打开会将示例写入当前浏览器，之后保留编辑。各入口共用这组数据。预置问答、历史稿、读书会判断和决策均为演示内容，未调用真实模型。中文正文为概述及读图笔记。

[data.mjs](./data.mjs) 包含示例原文、对话和出处。文稿在 `docs`，划词问答在 `threads`，知识点双链和话题双链分别在 `links`、`topicLinks`，决策修订在 `decision`。配套的两张 JPG 以 `image` 字段对应文件名。应用的 Markdown 导出不包含段落来源关系。

- [韦特《塔罗图解之钥》第二部](https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot/Part_2)，参看 XIV 与 XVII。
- [克劳利《托特之书》](https://pauladaunt.com/books/Aleister%20Crowley%20-%20The%20book%20of%20Thoth.pdf#page=104)，参看 XIV Art。
- [海伊艺术博物馆《节制》](https://high.org/collection/temperance/)，用于区分美德寓意画与塔罗图像的语境。
- 牌图由 Pamela Colman Smith 绘制，Saskia Jansen 扫描，1909 年版，维基共享资源标为公有领域。[节制](https://commons.wikimedia.org/wiki/File:RWS1909_-_14_Temperance.jpeg) · [星星](https://commons.wikimedia.org/wiki/File:RWS1909_-_17_Star.jpeg)
