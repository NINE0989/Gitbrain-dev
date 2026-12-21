import type {Editor,JSONContent} from '@tiptap/react'
import {integrate,openBranches,type SnapshotNode,type TargetBlock} from '@gitbrain/runtime'
import {markdownOf,parseMarkdown} from '../document/markdown.ts'

// Only a live *direct* branch can authorize a replacement. A nested branch
// uses the coordinate system of its own parent, never that of the target.
export function integrationTarget(editor:Editor,nodes:SnapshotNode[]) {
  const target=nodes[0]!
  const origins=new Set(nodes.slice(1).filter(n=>n.parent===target.id).map(n=>n.origin))
  const anchors=openBranches(target.branches).filter(b=>origins.has(b.id))
  const doc=editor.state.doc
  const blocks:TargetBlock[]=[]
  doc.forEach((node,pos)=>{
    const text=markdownOf(editor,{type:'doc',content:[node.toJSON()]})
    const replace=(node.type.name==='paragraph'||node.type.name==='heading') &&
      anchors.some(b=>b.from>pos && b.to<pos+node.nodeSize && doc.textBetween(b.from,b.to,'\n')===b.text)
    blocks.push({text,replace})
  })
  return {blocks,build(answer:string) {
    const content:JSONContent[]=[]
    for (const part of integrate(blocks,answer)) {
      if ('original' in part) {
        content.push(doc.child(part.original).toJSON())
        continue
      }
      const parsed=parseMarkdown(editor,part.markdown,true).content
      if (!parsed?.length) throw Error('无法解析局部修改，请重试。')
      if (part.replacement!==undefined) {
        const old=doc.child(part.replacement)
        const next=parsed[0]!
        if (parsed.length!==1 || next.type!==old.type.name || next.attrs?.level!==old.attrs.level || !next.content?.length)
          throw Error('模型修改了原文的段落结构，已保留原文。请重试或手写。')
      }
      content.push(...parsed)
    }
    const body={type:'doc',content}
    return {body,result:markdownOf(editor,body)}
  }}
}
