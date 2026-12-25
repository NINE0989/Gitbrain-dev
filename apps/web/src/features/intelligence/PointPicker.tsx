import {useEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {completedAnswer,overlaps,pointAt,requestAssist,resolvePoint,segmentPoint,segments,
  topicVerdict,type KnowledgePoint,type Segment,type TopicVerdict} from '@gitbrain/runtime'
import {Overlay} from '../document/Panels.tsx'
import {runtime} from './client.ts'
import {library,type IndexedTopic} from './topics.ts'
import {connect,verifyPoints,type Hint} from './points.ts'
import {hybrid} from '@gitbrain/retrieval'

type Props={source:KnowledgePoint;target?:Hint;pin:()=>void;close:()=>void;done:()=>void}
export function PointPicker({source,target,pin,close,done}:Props) {
  const [entries,load]=useState<IndexedTopic[]>()
  const [needle,search]=useState('')
  const [hits,rank]=useState<number[]>([])
  const [choice,choose]=useState(target)
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const [answer,show]=useState<TopicVerdict>()
  const pending=useRef<AbortController|null>(null)
  const pages=useMemo(()=>entries?.flatMap(t=>t.pages)??[],[entries])
  const from=resolvePoint(source,pages)
  const all=useMemo(()=>pages.flatMap(segments),[pages])
  useEffect(()=>{
    const task=new AbortController()
    library(task.signal).then(data=>{if(!task.signal.aborted) load(data)})
      .catch(()=>{if(!task.signal.aborted) warn('无法读取本机话题。')})
    return ()=>{task.abort();pending.current?.abort()}
  },[])
  useEffect(()=>{
    if(!entries) return
    const task=new AbortController()
    const query=needle.trim() || source.quote
    const options={limit:12,signal:task.signal}
    const data=all.map(({page,text},i)=>({id:String(i),node:page.node,label:page.title,text:page.title+'\n'+text}))
    const update=(found:{id:string}[])=>{
      if(task.signal.aborted) return
      const order=found.map(h=>Number(h.id))
      if(!needle.trim()) order.push(...all.map((_,i)=>i))
      rank([...new Set(order)].slice(0,30))
    }
    setStatus('正在本机查找…')
    const timer=setTimeout(async()=>{
      try {
        update(await hybrid().retrieve(query,data,options))
        update(await runtime('point-picker').search.retrieve(query,data,options))
      } catch { /* The initial keyword matches are still usable. */ }
      finally {if (!task.signal.aborted) setStatus('')}
    },100)
    return ()=>{clearTimeout(timer);task.abort()}
  },[needle,entries,all,source])
  function pick(hint?:Hint) {
    pending.current?.abort();setBusy(false);warn('');show(undefined);choose(hint)
  }
  function pickText(row:Segment,el:HTMLElement) {
    const selection=window.getSelection()
    if (!selection || !selection.rangeCount || selection.isCollapsed) return
    const range=selection.getRangeAt(0)
    if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) return
    const prefix=document.createRange()
    prefix.selectNodeContents(el)
    prefix.setEnd(range.startContainer,range.startOffset)
    const start=row.start+prefix.toString().length
    if(range.toString().trim()) pick({from:source,to:pointAt(row.page,start,start+range.toString().length),via:'手动'})
  }
  async function submit(model:boolean) {
    if (!choice || busy) return
    const task=new AbortController()
    pending.current=task
    setBusy(true);warn('')
    try {
      if (model) {
        await verifyPoints(choice,task.signal)
        const response=await requestAssist({action:'relate',webMode:'off',excerpts:[source.quote,choice.to.quote]},task.signal)
        const verdict=topicVerdict(await completedAnswer(response))
        await verifyPoints(choice,task.signal)
        show(verdict)
      } else {
        await connect(choice,task.signal,answer?.relation==='无关'?undefined:answer)
        if(!task.signal.aborted) done()
      }
    } catch(e) {if(!task.signal.aborted) warn(e instanceof Error?e.message:'未能完成关联，请重试。')}
    finally {if(!task.signal.aborted)setBusy(false)}
  }
  const title=(p:KnowledgePoint)=>pages.find(row=>row.node===p.node)?.title
  return createPortal(<Overlay name="关联知识点" close={close}>
    <div className="point-source"><small>起点 · {title(source)}</small>{source.quote}</div>
    {entries && !from && <p role="alert">起点原文已变化，请重新选取。</p>}
    <div className="point-actions">
      <input type="search" aria-label="搜索知识点" value={needle} placeholder="搜索话题或正文…" onChange={e=>{search(e.currentTarget.value);pick()}}/>
      <button title="保留选中的起点，稍后在任意话题划选另一处原文" onClick={pin}>去正文选另一处</button>
    </div>
    <div className="point-options">
      {hits.map(i=>{
        const row=all[i]!
        const {page,start,text}=row
        return <div key={i} className="point-option" data-picked={choice?.to.node===page.node&&text.includes(choice.to.quote)}>
          <div><small>{page.title}</small><span onMouseUp={e=>pickText(row,e.currentTarget)}>{text}</span></div>
          <button onClick={()=>pick({from:source,to:segmentPoint(row),via:'手动'})}
            disabled={!!from && overlaps(from,{page,start,end:start+text.length})}>选这段</button>
        </div>
      })}
      {!hits.length && <p role="status">{status || '可在正文里直接划选另一处。'}</p>}
    </div>
    {choice?<><div className="point-source"><small>终点 · {title(choice.to)}</small>{choice.to.quote}</div>
      {answer && <p className="point-answer"><strong>{answer.relation}</strong>　{answer.reason}</p>}
      <p>「模型判断」仅发送起点和终点的选文，可能计费。</p>
    </>:<p>直接划选结果中的几个字，或点击「选这段」关联整段。</p>}
    {error && <p role="alert">{error}</p>}
    <div className="point-actions">
      {busy?<button onClick={()=>{pending.current?.abort();setBusy(false)}}>取消</button>:
        <button disabled={!choice || !from} onClick={()=>void submit(true)}>模型判断</button>}
      <button className="point-primary" disabled={!choice||!from||busy} onClick={()=>void submit(false)}>建立双链</button>
    </div>
  </Overlay>,document.body)
}
