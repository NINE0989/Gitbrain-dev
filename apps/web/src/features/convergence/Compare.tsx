import {Fragment,useState,useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import type {SnapshotNode,SourceRef} from '@gitbrain/runtime'
import {Answer} from '../document/Answer.tsx'
import {QuotePreview} from '../document/QuotePreview.tsx'
import {Icon} from '../../icons.tsx'
import './reading.css'
export type Comparison={
 nodes:SnapshotNode[];excerpts:SourceRef[];judgment:string;destination?:string
 omitted?:string[];weights?:number[];writing?:boolean;decision?:boolean
}
export type CompareAction='decision'|'draft'|'generate'
type Props={destinations:{id:string;title:string}[];value:Comparison;change:(v:Comparison)=>void;close:()=>void;proceed:(a:CompareAction)=>void}

export function Compare({destinations,value,change,close,proceed}:Props) {
 const {nodes,excerpts,judgment,omitted=[],weights=nodes.map(()=>1),decision=false}=value
 const [selection,select]=useState<{id:string;text:string}>()
 const panel=useRef<HTMLElement>(null)
 const exitButton=useRef<HTMLButtonElement>(null)
 const field=useRef<HTMLTextAreaElement>(null)
 const [chosen,pick]=useState('')
 const drag=useRef<{x:number;sizes:number[];i:number}|undefined>(undefined)
 const active=nodes.filter(n=>!omitted.includes(n.id)&&n.markdown.trim())
 const writing=value.writing??!!judgment
 const update=(v:Partial<Comparison>)=>change({...value,...v})
 const latestClose=useRef(close);latestClose.current=close
 useEffect(()=>{
   const root=document.getElementById('root')!
   const old=root.inert
   const previous=document.activeElement
   root.inert=true
   exitButton.current?.focus({preventScroll:true})
   const exit=(e:KeyboardEvent)=>{
     if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopImmediatePropagation();latestClose.current()}
   }
   window.addEventListener('keydown',exit,true)
   return ()=>{
     window.removeEventListener('keydown',exit,true)
     root.inert=old
     if(previous instanceof HTMLElement && previous.isConnected)previous.focus({preventScroll:true})
   }
 },[])
 function sizes(){return Array.from(panel.current!.querySelectorAll('.reading-col'),n=>n.getBoundingClientRect().width)}
 function resize(start:number[],i:number,d:number){
    const w=[...start],a=w[i]!,b=w[i+1]!,min=295
    const delta=Math.max(min-a,Math.min(b-min,d))
    w[i]=a+delta;w[i+1]=b-delta;update({weights:w})
 }
 function take(node:SnapshotNode,text:string){
   if(!text.trim())return
   const r={node:node.id,label:node.title||'未命名文稿',text,revision:node.revision}
   if(!excerpts.some(x=>x.node===r.node&&x.text===text))update({excerpts:[...excerpts,r],omitted:omitted.filter(id=>id!==node.id)})
   select(undefined);window.getSelection()?.removeAllRanges();pick('')
 }
 return createPortal(<section className="parallel-reading" aria-label="并排阅读">
   <div className="reading-top">
     <Icon name="compare" size={20}/><b>并排阅读</b><span>{nodes.length} 篇</span>
     <button ref={exitButton} onClick={close} title="退出并排阅读 (Esc)"><Icon name="focus" size={17}/>退出并排阅读</button>
   </div>
   <div className="reading-viewport"><section className="reading-panes" ref={panel}
     style={{minWidth:'max(100%, '+(nodes.length*310)+'px)'}}>
     {nodes.map((node,i)=>{
       const clips=excerpts.filter(r=>r.node===node.id)
       const excluded=omitted.includes(node.id)
       const text=selection?.id===node.id?selection.text:''
       return <Fragment key={node.id}>
         {i>0&&<div role="separator" aria-orientation="vertical" aria-label="调整栏宽" tabIndex={0} className="reading-divider" title="拖动调整栏宽，双击均分"
           onPointerDown={e=>{e.preventDefault();drag.current={x:e.clientX,sizes:sizes(),i:i-1};e.currentTarget.setPointerCapture(e.pointerId)}}
           onPointerMove={e=>{const d=drag.current;if(d&&e.currentTarget.hasPointerCapture(e.pointerId))resize(d.sizes,d.i,e.clientX-d.x)}}
           onLostPointerCapture={()=>{drag.current=undefined}} onDoubleClick={()=>update({weights:undefined})}
           onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();resize(sizes(),i-1,e.key==='ArrowLeft'?-30:30)}}}/>}
         <section className="reading-col" style={{flex:weights[i]+' 1 0px'}}>
          <div className="reading-line"><h2><QuotePreview text={node.title||'未命名文稿'}/></h2>
           {text?<button className="clip-now" onMouseDown={e=>e.preventDefault()} onClick={()=>take(node,text)}>{clips.length?'再选一段':'本栏只用选文'}</button>:
             <button aria-expanded={chosen===node.id} className={'reading-tag'+(clips.length||excluded?' reading-limited':'')}
              title="调整本栏写入和收束范围" onClick={()=>pick(chosen===node.id?'':node.id)}>
              {excluded?'不参与':clips.length?'仅选文 · '+clips.length:'全文'}<Icon name="down" size={14}/></button>}
          </div>
          {chosen===node.id&&<div className="reading-clips">
            <div>本栏参与整理的内容</div>
            {clips.map((r,j)=><button title={r.text} key={j} onClick={()=>update({excerpts:excerpts.filter(x=>x!==r)})}><span>{r.text}</span><Icon name="close" size={14}/></button>)}
            <button onClick={()=>{update({excerpts:excerpts.filter(x=>x.node!==node.id),omitted:omitted.filter(id=>id!==node.id)});pick('')}}>使用本栏全文</button>
            <button disabled={excluded} onClick={()=>{update({omitted:[...omitted,node.id],excerpts:excerpts.filter(r=>r.node!==node.id)});pick('')}}>仅阅读，不参与整理</button>
          </div>}
          <div className="reading-text" onPointerDown={()=>{pick('');select(undefined)}}>
            <Answer value={node.markdown} quote={text=>select(text?{id:node.id,text}:undefined)}/>
          </div>
         </section>
       </Fragment>
     })}
   </section></div>
   <div className="reading-bottom">
     {!writing?<div className="reading-closed"><span>划选正文可限定本栏范围</span>
       <button className="reading-primary" onClick={()=>{update({writing:true});requestAnimationFrame(()=>field.current?.focus())}}><Icon name="pen" size={17}/>写下结论</button></div>:
       <div className="reading-form">
         <textarea ref={field} aria-label="我的结论" placeholder={decision?'写下决定，下一步补充理由…':'写下结论，或描述希望 AI 如何整理…'} rows={2} value={judgment} onChange={e=>update({judgment:e.target.value})}/>
         <div className="reading-actions"><button aria-label="收起整理区" title="收起，保留这次输入" onClick={()=>update({writing:false})}><Icon name="down"/></button>
          <span>{active.length} 栏参与{excerpts.length?' · '+excerpts.length+' 处选文':''}</span>
          <select aria-label="写入位置" value={decision?'decision':value.destination||''} onChange={e=>update({decision:e.target.value==='decision',destination:e.target.value==='decision'?undefined:e.target.value||undefined})}>
            <option value="">新建节点</option>{destinations.map(d=><option value={d.id} key={d.id}>追加到「{d.title}」</option>)}
            <option value="decision">记为决策</option>
          </select>
          {!decision&&<button disabled={!active.length} onClick={()=>proceed('generate')}><Icon name="spark" size={16}/>AI 整理</button>}
          <button className="reading-primary" disabled={!active.length||(decision&&!judgment.trim())} onClick={()=>proceed(decision?'decision':'draft')}>{decision?'补充理由':'预览写入'}</button>
         </div>
       </div>}
   </div>
 </section>,document.body)
}
