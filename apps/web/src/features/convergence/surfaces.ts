import {createContext, useContext, useLayoutEffect} from 'react'
import type {Fragment} from '@gitbrain/core/v1'
import type {integrationTarget} from './integration.ts'
import type {Editor,JSONContent} from '@tiptap/react'
import {blocks,align} from './blocks.ts'
import {closeHistory} from '@tiptap/pm/history'
import type {Anchor, Branch, SnapshotNode, SourceRef} from '@gitbrain/runtime'
import type {Evidence} from '../../store.ts'
import {isActive} from '../document/branches.ts'
import {traceInsertion,withSources,type referenceSet} from '../document/provenance.ts'
import {parseMarkdown} from '../document/markdown.ts'

export type Destination='new'|'append'|'replace'|'parent'|'rewrite'
export type Surface={
  editor:Editor
  fragments:()=>Fragment[]
  locate:(fragment:Fragment,offset?:number)=>void
  read:()=>SnapshotNode
  body:(anchor?:Anchor)=>JSONContent|undefined
  integration:(nodes:SnapshotNode[])=>ReturnType<typeof integrationTarget>
  verify:()=>Promise<boolean>
  write:(mode:Destination,markdown:string,refs:SourceRef[],anchor?:Anchor,body?:JSONContent,explicit?:number[])=>void
  create:(title:string,markdown:string,refs:SourceRef[],body?:JSONContent,explicit?:number[])=>void
  reveal:()=>void
}
export type Registry=Map<string,Surface>
export const Surfaces=createContext<Registry>(new Map())
export const NodeId=createContext('')

export function useSurface(id:string,surface:Surface) {
  const registry=useContext(Surfaces)
  useLayoutEffect(()=>{
    registry.set(id,surface)
    return ()=>{registry.delete(id)}
  })
}
export function snapshots(registry:Registry,ids:string[]) {
  return ids.map(id=>{
    const surface=registry.get(id)
    if (!surface) throw Error('节点尚未加载，请稍后重试。')
    return surface.read()
  })
}

export async function verify(registry:Registry,nodes:SnapshotNode[],ids:string[]) {
  const unique=[...new Set(ids)]
  const ok=await Promise.all(unique.map(id=>registry.get(id)?.verify()))
  for (const id of unique) {
    const prior=nodes.find(n=>n.id===id)
    const live=registry.get(id)?.read()
    if (ok.some(x=>!x) || !prior || !live || live.locked || JSON.stringify(prior)!==JSON.stringify(live))
      throw Error('来源、目标或版本已经变化。请复制需要保留的内容，重新打开收束。')
  }
}

export function evidence(refs:SourceRef[],value:string):Evidence[] {
  return refs.map(({label,text,node,revision,branch})=>({
    label:label+' · v'+revision,text,inserted:value,node,branch
  }))
}

export function writeTo(editor:Editor, rows:Branch[], mode:Destination, value:string, set:ReturnType<typeof referenceSet>, anchor?:Anchor, body?:JSONContent) {
  const before=editor.state.doc
  const range=mode==='parent' || mode==='replace'
  const branch=anchor?.branch ? rows.find(b=>b.id===anchor.branch && isActive(before,b)) : undefined
  if (range && (!anchor || (anchor.branch && !branch) ||
      before.textBetween(anchor.from,anchor.to,'\n',n=>n.type.name==='hardBreak'?'\n':'')!==anchor.text))
    throw Error('原文锚点已失效，请重新划选。')
  if (mode==='rewrite' && body) {
    // One undo group, but only touch the ranges that survived review.
    // ProseMirror can then map branch marks on unchanged blocks precisely.
    const next=editor.schema.nodeFromJSON(withSources(editor,body,set,before))
    next.check()
    const a=blocks(before),b=blocks(next)
    const tr=closeHistory(editor.state.tr)
    for (const change of align(a,b).reverse()) {
      const from=a[change.fromA]?.pos??before.content.size
      const to=a[change.toA]?.pos??before.content.size
      tr.replaceWith(from,to,b.slice(change.fromB,change.toB).map(x=>x.node))
    }
    if (before.eq(next) || !tr.doc.eq(next)) throw Error('请检查勾选的改动，正文没有更新。')
    editor.view.dispatch(tr)
    editor.view.dispatch(closeHistory(editor.state.tr))
    return {before,branch:undefined}
  }
  const parsed=(body??parseMarkdown(editor,value,true)).content
  if (!parsed?.length) throw Error('请填写内容。')
  const target=range ? {from:anchor!.from,to:anchor!.to}
    : mode==='rewrite' ? {from:0,to:before.content.size}
    : anchor ? before.resolve(anchor.to).after(1) : before.content.size
  const inline=range && parsed.length===1 && (parsed[0]?.type==='paragraph' ||
    (body && typeof target!=='number' && parsed[0]?.type===before.resolve(target.from).parent.type.name && before.resolve(target.from).sameParent(before.resolve(target.to))))
  const content=inline ? parsed[0]!.content??[] : parsed
  // Keep the accepted patch in a separate undo group, even right after typing.
  editor.view.dispatch(closeHistory(editor.state.tr))
  const inserted=editor.chain().insertContentAt(target,content).command(({tr})=>{
    traceInsertion(tr,set)
    return true
  }).run()
  if (!inserted || before.eq(editor.state.doc))
    throw Error('未能写入，请检查正文和目标内容。')
  editor.view.dispatch(closeHistory(editor.state.tr))
  return {before,branch:range?branch:undefined}
}
