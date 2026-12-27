import {useContext,useState} from 'react'
import {createPortal} from 'react-dom'
import type {Editor} from '@tiptap/react'
import {closeHistory} from '@tiptap/pm/history'
import type {SourceRef} from '@gitbrain/runtime'
import {Icon} from '../../icons.tsx'
import {Surfaces,type Surface} from '../convergence/surfaces.ts'
import {Overlay} from './Panels.tsx'
import {QuotePreview} from './QuotePreview.tsx'
import {referenceSet,type Materials,type Trace} from './provenance.ts'

function paragraphs(surface:Surface) {
  return surface.fragments().filter(row=>/^\d+$/.test(row.id))
}

// Never jump to an arbitrary copy of a duplicated phrase. The excerpt stays
// readable even when the original has been edited or removed.
function matchSource(surface:Surface,ref:SourceRef) {
  const live=surface.read()
  if (ref.branch) {
    const branch=live.branches.find(item=>item.id===ref.branch)
    if (!branch || branch.detached || branch.merged) return
    return {open:()=>surface.locate({id:'branch:'+branch.id,node:ref.node,label:ref.label,text:ref.text})}
  }
  if (live.markdown===ref.text) {
    const first=paragraphs(surface).find(row=>row.text.trim())
    return {open:()=>{if (first) surface.locate(first)}}
  }
  const rows=paragraphs(surface)
  const text=rows.map(row=>row.text).join('\n')
  const start=text.indexOf(ref.text)
  if (start<0 || start!==text.lastIndexOf(ref.text)) return
  let offset=start
  for (const row of rows) {
    if (offset<row.text.length) return {open:()=>surface.locate(row,offset)}
    offset-=row.text.length+1
  }
}

type Props={
  editor:Editor
  pos:number
  id:string
  materials?:Materials
  close:()=>void
  save:(sources:Materials)=>void
  follow:(open:()=>void)=>void
}

export function ParagraphSources({editor,pos,id,materials,close,save,follow}:Props) {
  const registry=useContext(Surfaces)
  const [original]=useState(()=>editor.state.doc.nodeAt(pos)!)
  const trace:Trace|undefined=original.attrs.trace
  const [refs,setRefs]=useState(()=>trace?materials?.[trace.key]??[]:[])
  const [chosen,setChosen]=useState(()=>trace?.chosen??[])
  const [adding,setAdding]=useState(!refs.length)
  const [source,select]=useState('')
  const [error,warn]=useState('')
  const options=Array.from(registry.keys()).filter(key=>key!==id)
  const selected=registry.get(source || options[0] || '')
  function accept() {
    if (!editor.isEditable || original!==editor.state.doc.nodeAt(pos)) {
      warn('段落已变化，请重新打开来源。')
      return
    }
    if (trace && trace.original===original.textContent && materials?.[trace.key]===refs &&
      JSON.stringify(chosen)===JSON.stringify(trace.chosen)) {
      close()
      return
    }
    const set=referenceSet(refs)
    const key=trace && materials?.[trace.key]===refs?trace.key:set.key
    const next:Trace={key,chosen,original:original.textContent}
    const transaction=closeHistory(editor.state.tr).setNodeAttribute(pos,'trace',next)
    editor.view.dispatch(transaction)
    editor.view.dispatch(closeHistory(editor.state.tr))
    if (key===set.key) save({[key]:refs})
    close()
  }
  return createPortal(<Overlay name="本段来源" close={close}>
    <div className="trace-panel">
      <div className="trace-paragraph"><QuotePreview text={original.textContent}/></div>
      {trace && trace.original!==original.textContent && <small>这段文字已修改，请核对来源。</small>}
      {!!refs.length && <div className="trace-list">
        <small>勾选本段采用的来源，其余保留为参考材料。</small>
        {refs.map((ref,index)=>{
          const surface=registry.get(ref.node)
          const match=surface && matchSource(surface,ref)
          const checked=chosen.includes(index)
          return <section key={index}>
            <label><input type="checkbox" checked={checked} onChange={()=>setChosen(checked?
              chosen.filter(i=>i!==index):[...chosen,index])}/>
              <strong>{ref.label}</strong></label>
            <p><QuotePreview text={ref.text}/></p>
            <div className="line"><small>取材时 · v{ref.revision}</small>
              {match && surface?<button onClick={()=>{
                const current=registry.get(ref.node)
                const hit=current && matchSource(current,ref)
                if (!hit) {warn('原文已变化，请重新核对。');return}
                close()
                follow(()=>{
                  current.reveal()
                  requestAnimationFrame(()=>hit.open())
                })
              }}>查看原文<Icon name="arrow" size={15}/></button>:
                <small>{surface?'原文位置待核对':'来源节点已移除'}</small>}
            </div>
          </section>
        })}
      </div>}
      {adding && selected && <div className="trace-picker">
        <select aria-label="来源节点" value={source || options[0]} onChange={e=>select(e.target.value)}>
          {options.map(key=><option key={key} value={key}>{registry.get(key)?.read().title || '未命名文稿'}</option>)}
        </select>
        {paragraphs(selected).filter(row=>row.text.trim()).map(row=>
          <button key={row.id} disabled={refs.some(ref=>ref.node===row.node && ref.text===row.text)}
            onClick={()=>{
              const node=selected.read()
              setRefs([...refs,{node:node.id,revision:node.revision,label:node.title||'未命名文稿',text:row.text}])
              setChosen([...chosen,refs.length])
              setAdding(false)
            }}><Icon name="plus" size={15}/><QuotePreview text={row.text}/></button>)}
      </div>}
      {error && <p role="alert">{error}</p>}
    </div>
    <div className="line trace-actions">
      {!!options.length && !!refs.length && <button onClick={()=>setAdding(!adding)}>
        <Icon name={adding?'close':'plus'}/>{adding?'收起':'添加来源'}</button>}
      <button className="primary" disabled={!refs.length} onClick={accept}>确认来源</button>
    </div>
  </Overlay>,document.body)
}
