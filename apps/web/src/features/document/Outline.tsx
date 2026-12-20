import { useLayoutEffect, useMemo, useState } from 'react'
import { Extension, type Editor } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { Icon } from '../../icons.tsx'

const key=new PluginKey<DecorationSet>('document-outline')
export const Outline=Extension.create({
  name:'documentOutline',
  addProseMirrorPlugins() {
    return [new Plugin({
      key,
      state:{
        init:()=>DecorationSet.empty,
        apply(tr,old) {
          const hidden=tr.getMeta(key) as Decoration[]|undefined
          return hidden ? DecorationSet.create(tr.doc,hidden) : old.map(tr.mapping,tr.doc)
        }
      },
      props:{decorations(state){return key.getState(state)}}
    })]
  }
})

type Section={id:string; name:string; level:number; depth:number; pos:number; blocks:{from:number;to:number}[]}
function sections(doc:Editor['state']['doc']) {
  const intro:Section={id:'intro',name:'开头正文',level:0,depth:0,pos:-1,blocks:[]}
  const result=[intro]
  const counts=new Map<string,number>()
  const parents:number[]=[]
  doc.forEach((node,pos)=>{
    if (node.type.name==='heading') {
      const level=Number(node.attrs.level)
      const name=node.textContent
      const label=level+'-'+name
      const occurrence=(counts.get(label) ?? 0)+1
      counts.set(label,occurrence)
      while (parents.length && parents.at(-1)!>=level) parents.pop()
      result.push({id:occurrence+'-'+label,level,name,pos,depth:parents.length,blocks:[]})
      parents.push(level)
    } else result.at(-1)!.blocks.push({from:pos,to:pos+node.nodeSize})
  })
  return result.filter(s=>s.pos!==-1 || s.blocks.length>0)
}

// Keep every heading visible, even when its parent is closed. Each arrow
// toggles the text of that entire subtree. Folds never touch Markdown or undo.
export function SectionButtons({editor,collapsed,folds,fold}:{
  editor:Editor; collapsed:boolean; folds?:string[]; fold:(keys:string[],all:boolean)=>void
}) {
  const doc=editor.state.doc
  const outline=useMemo(()=>sections(doc),[doc])
  const [offsets,setOffsets]=useState<Record<number,number>>({})
  const closed=useMemo(()=>new Set(collapsed ? outline.map(s=>s.id) : folds),[collapsed,outline,folds])
  useLayoutEffect(()=>{
    const hidden=outline.filter(s=>closed.has(s.id)).flatMap(s=>s.blocks.map(b=>
      Decoration.node(b.from,b.to,{class:'section-hidden'})))
    if (closed.size) for (const s of outline) {
      if (s.depth) hidden.push(Decoration.node(s.pos,s.pos+doc.nodeAt(s.pos)!.nodeSize,
        {style:'margin-inline-start: '+s.depth*18+'px'}))
    }
    editor.view.dispatch(editor.state.tr.setMeta(key,hidden).setMeta('addToHistory',false))
    const root=editor.view.dom
    function measure() {
      if (editor.isDestroyed || editor.state.doc!==doc) return
      const next:Record<number,number>={}
      for (const s of outline) {
        if (s.pos<0) continue
        const heading=editor.view.nodeDOM(s.pos)
        if (heading instanceof HTMLElement) {
          next[s.pos]=heading.offsetTop+parseFloat(getComputedStyle(heading).lineHeight)/2
        }
      }
      setOffsets(next)
    }
    const resize=new ResizeObserver(measure)
    resize.observe(root)
    measure()
    return ()=>resize.disconnect()
  },[editor,doc,outline,closed])
  return <div className="section-controls" contentEditable={false}>
    {outline.map((s,i)=>{
      const group=[s]
      if (s.pos>=0) for (let j=i+1;j<outline.length;j++) {
        const other=outline[j]!
        if (other.level<=s.level) break
        group.push(other)
      }
      const contents=group.filter(n=>n.blocks.length)
      if (!contents.length) return null
      const open=contents.some(n=>!closed.has(n.id))
      const label=(open?'收起':'展开')+(s.pos<0?'开头正文':'章节 '+s.name)
      return <button type="button" key={s.pos} title={label} aria-label={label} aria-expanded={open}
        className={'section-button'+(s.pos<0?' intro':'')} style={{top:offsets[s.pos],marginInlineStart:closed.size?s.depth*18:0}}
        onClick={()=>{
          const next=new Set(closed)
          for (const section of contents) {
            if (open) next.add(section.id)
            else next.delete(section.id)
          }
          const ids=outline.filter(n=>n.blocks.length).map(n=>n.id)
          fold(ids.filter(id=>next.has(id)),ids.every(id=>next.has(id)))
        }}><Icon name="down" size={16}/></button>
    })}
  </div>
}
