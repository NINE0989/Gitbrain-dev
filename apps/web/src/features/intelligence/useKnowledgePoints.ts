import {useEffect} from 'react'
import type {Editor,JSONContent} from '@tiptap/react'
import type {Node} from '@tiptap/pm/model'
import {Plugin,PluginKey} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {pointAt,resolvePoint,type KnowledgePage} from '@gitbrain/runtime'
import {explore,pointView,textChange,type Hint} from './points.ts'
import type {Scope} from '../document/Manuscript.tsx'

const key=new PluginKey<DecorationSet>('knowledge-points')
export function readingText(doc:Node,topic:string,node:string) {
  const positions:number[]=[]
  let text='',first=true
  doc.descendants((block,p)=>{
    if(!block.isTextblock) return
    if(!first) {positions.push(p);text+='\n'}
    first=false
    block.descendants((child,offset)=>{
      const part=child.isText?child.text!:child.type.name==='hardBreak'?'\n':''
      for(let i=0;i<part.length;i++) positions.push(p+1+offset+i)
      text+=part
    })
    return false
  })
  const page:KnowledgePage={topic,node,text,title:''}
  return {page,positions}
}
export function selectedPoint(scope:Scope,topic:string,id:string) {
  const {page,positions}=readingText(scope.snapshot,topic,id)
  const start=positions.findIndex(p=>p>=scope.from)
  const end=positions.findIndex(p=>p>=scope.to)
  return pointAt(page,start,end<0?page.text.length:end)
}

export function useKnowledgePoints(editor:Editor,id:string,body:JSONContent,disabled:boolean) {
  useEffect(()=>{
    if(editor.isDestroyed || disabled) return
    const root=editor.view.dom
    let hints:Hint[]=[]
    editor.registerPlugin(new Plugin({
      key,state:{init:()=>DecorationSet.empty,apply(tr,previous){
        return tr.getMeta(key)??(tr.docChanged?DecorationSet.empty:previous)
      }},props:{decorations:state=>key.getState(state)}
    }))
    function draw(event:Event) {
      if(editor.isDestroyed || editor.view.composing) return
      hints=(event as CustomEvent<Hint[]>).detail.filter(h=>h.from.node===id)
      const {doc,tr}=editor.state
      if(!hints.length && !key.getState(editor.state)?.find().length) return
      const {page,positions}=readingText(doc,hints[0]?.from.topic??'',id)
      const spans:Decoration[]=[]
      hints.forEach(({from,id},i)=>{
        const range=resolvePoint(from,[page])
        if(!range) return
        spans.push(Decoration.inline(positions[range.start]!,positions[range.end-1]!+1,
          {class:'knowledge-point '+(id?'is-linked':'is-suggested'),'data-knowledge':String(i)}))
      })
      editor.view.dispatch(tr.setMeta(key,DecorationSet.create(doc,spans)).setMeta('addToHistory',false))
    }
    let timer=0
    function leave(){clearTimeout(timer)}
    function show(e:MouseEvent) {
      leave()
      const el=e.target instanceof Element?e.target.closest<HTMLElement>('[data-knowledge]'):null
      if(!el || e.buttons || e.altKey || (e.type==='click' && el.closest('[data-branch],a'))) return
      const at=hints[Number(el.dataset.knowledge)]
      if(!at) return
      const rect=Array.from(el.getClientRects()).find(r=>r.top<=e.clientY && r.bottom>=e.clientY)
      if(!rect) return
      const open=()=>{
        if(!el.isConnected || document.querySelector('dialog[open],.assist,.mark-palette') || !window.getSelection()?.isCollapsed) return
        const matches=hints.filter(h=>h.from.quote===at.from.quote && h.from.before===at.from.before && h.from.after===at.from.after)
        explore({source:at.from,matches,rect})
      }
      if(e.type==='click') open()
      else timer=window.setTimeout(open,460)
    }
    window.addEventListener(pointView,draw)
    root.addEventListener('mouseover',show)
    root.addEventListener('mouseout',leave)
    root.addEventListener('mousedown',leave)
    root.addEventListener('click',show)
    return ()=>{
      leave()
      window.removeEventListener(pointView,draw)
      root.removeEventListener('mouseover',show)
      root.removeEventListener('mouseout',leave)
      root.removeEventListener('mousedown',leave)
      root.removeEventListener('click',show)
      if(!editor.isDestroyed) editor.unregisterPlugin(key)
      window.dispatchEvent(new Event(textChange))
    }
  },[editor,id,disabled])
  useEffect(()=>{window.dispatchEvent(new Event(textChange))},[id,body,disabled])
}
