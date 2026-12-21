import {useLayoutEffect,useMemo,useRef,useState} from 'react'
import {EditorContent,Extension,useEditor,type Editor,type JSONContent} from '@tiptap/react'
import {Plugin,PluginKey,type Transaction} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {reviewExtensions} from '../document/editor.ts'
import {useSelection} from '../document/Manuscript.tsx'
import {markdownOf,parseMarkdown} from '../document/markdown.ts'
import {align,blocks,type Block} from './blocks.ts'
import type {ReviewData} from './Converge.tsx'

const key=new PluginKey<DecorationSet>('review-changes')
const changes=Extension.create({
  name:'reviewChanges',
  addProseMirrorPlugins(){
    return [new Plugin({
      key,
      state:{
        init:()=>DecorationSet.empty,
        apply(tr,old){return tr.getMeta(key)??(tr.docChanged?old.map(tr.mapping,tr.doc):old)}
      },
      props:{decorations:state=>key.getState(state)}
    })]
  }
})
const extensions=[...reviewExtensions,changes]

type Mark={id:string;kind:'add'|'remove';step:number;block:Block;pos:number}
export type Result={value:string;body:JSONContent;unchanged:boolean;steps:number;off:number}

// Deletions are anchored to the immutable original, additions to positions
// mapped through edits in the proposal. Typing above a switch must not shift
// its choice onto a different paragraph.
function remap(off:Set<string>,tr:Transaction) {
  if (!off.size) return off
  const next=new Set<string>()
  for(const id of off) {
    if (id.startsWith('-')) {next.add(id);continue}
    const mapped=tr.mapping.mapResult(Number(id.slice(1)),1)
    if (!mapped.deleted) next.add('+'+mapped.pos)
  }
  return next
}

function proposal(before:Block[],after:Block[],end:number,off:Set<string>) {
  const marks:Mark[]=[]
  const kept:Block[]=[]
  let i=0,step=0,skipped=0
  for(const range of align(before,after)) {
    step++
    while (i<range.fromB) kept.push(after[i++]!)
    // Interleave adjacent replacements so that preserving one old block
    // does not move it ahead of all accepted edits in the same region.
    let j=range.fromA
    while (j<range.toA || i<range.toB) {
      if (j<range.toA) {
        const block=before[j++]!
        const id='-'+block.index
        marks.push({id,kind:'remove',step,block,pos:after[i]?.pos??end})
        if (off.has(id)) {kept.push(block);skipped++}
      }
      if (i<range.toB) {
        const block=after[i++]!
        const id='+'+block.pos
        marks.push({id,kind:'add',step,block,pos:block.pos})
        if (!off.has(id)) kept.push(block)
        else skipped++
      }
    }
  }
  return {marks,kept:kept.concat(after.slice(i)),steps:step,skipped}
}

// Original blocks are read-only widgets cloned from the same editor renderer.
// They never enter the editable document, clipboard, history or final result.
function decorate(mark:Mark,source:Editor,disabled:boolean) {
  const {id,kind,step,block,pos}=mark
  const attrs={'data-change':id,'data-step':String(step),class:'diff-'+kind+(disabled?' diff-off':'')}
  if (kind==='add') return Decoration.node(pos,pos+block.node.nodeSize,attrs)
  return Decoration.widget(pos,()=>{
    const el=source.view.nodeDOM(block.pos)!.cloneNode(true) as HTMLElement
    for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,value)
    return el
  },{key:id+':'+step+':'+disabled,side:-1,ignoreSelection:true,stopEvent:()=>true})
}

function CleanResult({body}:{body:JSONContent}) {
  const editor=useEditor({extensions:reviewExtensions,editable:false,content:body,
    editorProps:{attributes:{class:'prose'}}})
  return <EditorContent className="synth-rendered" editor={editor}/>
}

type Props={data:ReviewData;formatted:boolean;change:(result:Result)=>void}
export function DiffEditor({data,formatted,change}:Props) {
  const [off,setOff]=useState(new Set<string>())
  const [offsets,setOffsets]=useState<Record<string,number>>({})
  const wrap=useRef<HTMLDivElement>(null)
  const source=useEditor({extensions:reviewExtensions,editable:false})
  const [original]=useState(()=>data.base??parseMarkdown(source,data.original))
  const [initial]=useState(()=>{
    if (data.body) return data.body
    if (data.result===data.original) return original
    const parsed=parseMarkdown(source,data.result,true)
    const first=original.content?.[0]
    if (data.plan.anchor && first?.type==='heading' && parsed.content?.length===1 && parsed.content[0]?.type==='paragraph')
      return {type:'doc',content:[{...first,content:parsed.content[0].content}]}
    return parsed
  })
  const editor=useEditor({
    extensions,content:initial,
    editorProps:{
      attributes:{class:'prose review-prose',role:'textbox','aria-label':'收束结果','aria-multiline':'true',spellcheck:'false'},
      handleDOMEvents:{
        beforeinput(view,e):boolean{
          if (e.inputType!=='insertText' || !e.data?.includes('\n') || e.isComposing || !e.cancelable) return false
          const {from,to,$from}=view.state.selection
          if ($from.parent.type.spec.code) return false
          e.preventDefault()
          return editor.commands.insertContentAt({from,to},parseMarkdown(editor,e.data).content??[])
        }
      },
      handlePaste(view,event):boolean{
        const text=event.clipboardData?.getData('text/plain')
        if (!text || view.state.selection.$from.parent.type.spec.code || !text.includes('\n')) return false
        return editor.commands.insertContent(parseMarkdown(editor,text).content??[])
      }
    },
    onUpdate({editor,transaction}){setOff(old=>remap(old,transaction));setDoc(editor.state.doc)}
  })
  const [doc,setDoc]=useState(editor.state.doc)
  useSelection(editor,!formatted,()=>{})
  // Node.eq compares schema types by identity. Use the editable schema on
  // both sides, including when all suggestions are switched off.
  const before=useMemo(()=>data.original.trim()?blocks(editor.schema.nodeFromJSON(original)):[],[editor,original,data.original])
  const {marks,kept,steps,skipped}=useMemo(()=>proposal(before,blocks(doc),doc.content.size,off),[before,doc,off])
  const body=useMemo(()=>({type:'doc',content:kept.map(b=>b.node.toJSON())}),[kept])

  useLayoutEffect(()=>{
    source.commands.setContent(original,{emitUpdate:false})
  },[source,original])
  useLayoutEffect(()=>{
    if (editor.state.doc!==doc) return
    const set=DecorationSet.create(doc,marks.map(m=>decorate(m,source,off.has(m.id))))
    editor.view.dispatch(editor.state.tr.setMeta(key,set).setMeta('addToHistory',false))
    const unchanged=kept.length===before.length && kept.every((b,i)=>b.node.eq(before[i]!.node))
    const inlineHeading=data.plan.anchor && kept.length===1 && kept[0]!.node.type.name==='heading'
    const value=kept.length?markdownOf(editor,body):''
    change({value:inlineHeading?value.replace(/^#{1,6} /,''):value,body,unchanged,steps,off:skipped})
    function measure(){
      const root=editor.view.dom
      const offsets:Record<string,number>={}
      for(const el of root.querySelectorAll<HTMLElement>(':scope > [data-change]')) {
        const line=parseFloat(getComputedStyle(el).lineHeight)||24
        offsets[el.dataset.change!]=el.offsetTop+Math.min(el.offsetHeight,line)/2
      }
      setOffsets(offsets)
    }
    const observer=new ResizeObserver(measure)
    observer.observe(editor.view.dom)
    measure()
    return ()=>observer.disconnect()
  },[editor,source,doc,marks,off,change,body,steps,skipped,kept,before,data.plan.anchor])
  useLayoutEffect(()=>{
    const root=editor.view.dom
    let frame=0
    function reveal(){
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>{
        if (editor.isDestroyed || !editor.isFocused || editor.view.composing) return
        const rect=editor.view.coordsAtPos(editor.state.selection.head)
        // A caret next to hidden TeX can report a zero rect. It provides
        // no usable camera position, and following it would pan on every key.
        if (rect.bottom<=rect.top) return
        const toolbar=wrap.current?.closest('.review')?.querySelector('.review-tools')
        root.dispatchEvent(new CustomEvent('gitbrain:reveal',{bubbles:true,detail:{
          top:rect.top-(toolbar?.getBoundingClientRect().height??0),bottom:rect.bottom
        }}))
      })
    }
    root.addEventListener('input',reveal)
    root.addEventListener('keyup',reveal)
    return ()=>{
      cancelAnimationFrame(frame)
      root.removeEventListener('input',reveal)
      root.removeEventListener('keyup',reveal)
    }
  },[editor])
  return <>
    <div className="diff-editor" hidden={formatted} ref={wrap}>
      <EditorContent editor={editor}/>
      {marks.map((mark,i)=>{
        const add=mark.kind==='add'
        const enabled=!off.has(mark.id)
        const title=add?(enabled?'不采用这段新增':'采用这段新增'):(enabled?'保留这段原文':'删除这段原文')
        return <button key={mark.id} type="button" className={'diff-switch '+mark.kind} aria-pressed={enabled}
          title={title} aria-label={(add?'新增':'删除')+'改动 '+(i+1)} style={{top:offsets[mark.id]}}
          onClick={()=>setOff(old=>{
            const next=new Set(old)
            if (next.has(mark.id)) next.delete(mark.id)
            else next.add(mark.id)
            return next
          })}>{add?'＋':'−'}</button>
      })}
    </div>
    {formatted && (kept.length?<CleanResult body={body}/>:<small>没有选中要写入的内容</small>)}
  </>
}
