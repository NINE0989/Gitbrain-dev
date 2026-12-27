import { useLayoutEffect, useMemo, useState } from 'react'
import { Extension, type Editor } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type {Trace} from './provenance.ts'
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
export function SectionButtons({editor,collapsed,folds,fold,onSources,canAdd}:{
  onSources?:(pos:number)=>void; canAdd:boolean
  editor:Editor; collapsed:boolean; folds?:string[]; fold:(keys:string[],all:boolean)=>void
}) {
  const doc=editor.state.doc
  const outline=useMemo(()=>sections(doc),[doc])
  const [offsets,setOffsets]=useState<Record<number,number>>({})
  const [buttons,setButtons]=useState<{pos:number;top:number;trace?:Trace;changed:boolean}[]>([])
  const selection=editor.state.selection
  const cursor=canAdd && editor.isFocused && selection.empty && selection.$head.depth ? selection.$head.before(1) : -1
  const closed=useMemo(()=>new Set(collapsed ? outline.map(s=>s.id) : folds),[collapsed,outline,folds])
  useLayoutEffect(()=>{
    const hidden=outline.filter(s=>closed.has(s.id)).flatMap(s=>s.blocks.map(b=>
      Decoration.node(b.from,b.to,{class:'section-hidden'})))
    if (closed.size) for (const s of outline) {
      if (s.depth) hidden.push(Decoration.node(s.pos,s.pos+doc.nodeAt(s.pos)!.nodeSize,
        {style:'margin-inline-start: '+s.depth*18+'px'}))
    }
    doc.forEach((node,pos)=>{
      if (node.attrs.trace && node.textContent.trim()) hidden.push(Decoration.node(pos,pos+node.nodeSize,{class:'with-sources'}))
    })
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
      const visible:typeof buttons=[]
      doc.forEach((node,pos)=>{
        const trace:Trace|undefined=node.attrs.trace
        if ((!trace && pos!==cursor) || !('trace' in node.attrs) || !node.textContent.trim()) return
        const el=editor.view.nodeDOM(pos)
        if (!(el instanceof HTMLElement) || !el.offsetHeight) return
        visible.push({pos,trace,top:el.offsetTop+(trace?el.offsetHeight-29:0),changed:!!trace && trace.original!==node.textContent})
      })
      setButtons(visible)
      setOffsets(next)
    }
    const resize=new ResizeObserver(measure)
    resize.observe(root)
    measure()
    return ()=>resize.disconnect()
  },[editor,doc,outline,closed,cursor])
  return <div className="section-controls" contentEditable={false}>
    {onSources && buttons.map(({pos,top,trace,changed})=>
      <button key={'source-'+pos} className={trace?'source-badge':'add-source'} style={{top}}
        aria-label={trace?'查看本段来源':'为本段添加来源'} title={trace?'查看本段来源':'为本段添加来源'}
        onMouseDown={e=>e.preventDefault()} onClick={()=>onSources(pos)}>
        <Icon name="links" size={15}/>
        {trace && (changed?'待核对':trace.chosen.length?'来源 '+trace.chosen.length:'参考材料')}
      </button>)}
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
