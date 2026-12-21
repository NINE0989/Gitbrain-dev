import {createContext, useContext, useLayoutEffect} from 'react'
import type {Fragment} from '@gitbrain/core/v1'
import type {integrationTarget} from './integration.ts'
import type {Editor} from '@tiptap/react'
import {closeHistory} from '@tiptap/pm/history'
import type {Anchor, Branch, SnapshotNode, SourceRef} from '@gitbrain/runtime'
import type {Evidence} from '../../store.ts'
import {isActive} from '../document/branches.ts'
import {parseMarkdown} from '../document/markdown.ts'

export type Destination='new'|'append'|'replace'|'parent'|'rewrite'
export type Surface={
  fragments:()=>Fragment[]
  locate:(fragment:Fragment)=>void
  read:()=>SnapshotNode
  integration:(nodes:SnapshotNode[])=>ReturnType<typeof integrationTarget>
  verify:()=>Promise<boolean>
  write:(mode:Destination,markdown:string,refs:SourceRef[],anchor?:Anchor)=>void
  create:(title:string,markdown:string,refs:SourceRef[])=>void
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

export function writeTo(editor:Editor, rows:Branch[], mode:Destination, value:string, anchor?:Anchor) {
  const before=editor.state.doc
  const range=mode==='parent' || mode==='replace'
  const branch=anchor?.branch ? rows.find(b=>b.id===anchor.branch && isActive(before,b)) : undefined
  if (range && (!anchor || (anchor.branch && !branch) ||
      before.textBetween(anchor.from,anchor.to,'\n',n=>n.type.name==='hardBreak'?'\n':'')!==anchor.text))
    throw Error('原文锚点已失效，请重新划选。')
  const parsed=parseMarkdown(editor,value,true).content
  if (!parsed?.length) throw Error('请填写内容。')
  const target=range ? {from:anchor!.from,to:anchor!.to}
    : mode==='rewrite' ? {from:0,to:before.content.size}
    : anchor ? before.resolve(anchor.to).after(1) : before.content.size
  const content=range && parsed.length===1 && parsed[0]?.type==='paragraph' ? parsed[0].content??[] : parsed
  // Keep the accepted patch in a separate undo group, even right after typing.
  editor.view.dispatch(closeHistory(editor.state.tr))
  if (!editor.commands.insertContentAt(target,content) || before.eq(editor.state.doc))
    throw Error('未能写入，请检查正文和目标内容。')
  editor.view.dispatch(closeHistory(editor.state.tr))
  return {before,branch:range?branch:undefined}
}
