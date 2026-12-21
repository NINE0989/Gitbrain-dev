// Block numbers belong to the request snapshot. The model never chooses a
// writable range or returns the text of the untouched blocks.
export type TargetBlock={text:string;replace:boolean}
export type IntegrationPart={original:number}|{markdown:string;replacement?:number}

export const integrationPrompt=[
  '这次只提交增量修改。第一份材料是编号的母节点原文，其余为分支和约束。合并有价值的细节和依据，避免重复，不要复述整篇母节点。',
  '每处修改用一行 @@ after N 开始，下一行写要插入的 Markdown，N 是原文块的编号。优先在相关段落后补充，找不到位置就追加在末块后。',
  '只有标注「可替换」的原文块允许用 @@ replace N 换成一段完整的新原文。保留该块内无关的条件、措辞、公式和引用，标题需保持原层级。不能删除、改写其他块。',
  '可多次插入，每次都以原编号定位。指令行不带其他文字。第一行必须是指令，不要加说明、外层围栏或输出原文块编号标签。'
].join('')

export function numbered(blocks:TargetBlock[]) {
  return blocks.map(({text,replace},i)=>'【'+(i+1)+(replace?' · 可替换':'')+'】\n'+text).join('\n\n')
}

export function integrate(blocks:TargetBlock[],response:string):IntegrationPart[] {
  const changes=new Map<number,{after:string[];replacement?:string}>()
  const fail=()=>Error('模型返回的修改无法安全定位，原文未改动。请重试或手写。')
  const sections=response.trim().replaceAll('\r\n','\n').split(/(?=^@@)/m)
  for (const section of sections) {
    const match=/^@@ (after|replace) ([1-9]\d*)[ \t]*\n([\s\S]+)$/.exec(section)
    if (!match) throw fail()
    const index=Number(match[2])-1
    const block=blocks[index]
    const markdown=match[3]!.trim()
    if (!block || !markdown) throw fail()
    const change=changes.get(index)??{after:[]}
    if (match[1]==='replace') {
      if (!block.replace || change.replacement!==undefined) throw fail()
      change.replacement=markdown
    } else change.after.push(markdown)
    changes.set(index,change)
  }
  const result:IntegrationPart[]=[]
  blocks.forEach((_,original)=>{
    const change=changes.get(original)
    result.push(change?.replacement?{markdown:change.replacement,replacement:original}:{original})
    for (const markdown of change?.after??[]) result.push({markdown})
  })
  return result
}
