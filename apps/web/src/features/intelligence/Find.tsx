import {useContext,useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import type {Fragment, Hit} from '@gitbrain/core/v1'
import {hybrid} from '@gitbrain/retrieval'
import {Surfaces} from '../convergence/surfaces.ts'
import {TopicContext, runtime} from './client.ts'
import {Overlay} from '../document/Panels.tsx'
import {Icon} from '../../icons.tsx'

export function Find(){
  const topic=useContext(TopicContext)
  const surfaces=useContext(Surfaces)
  const [rows,setRows]=useState<Fragment[]>()
  const [query,setQuery]=useState('')
  const [hits,setHits]=useState<Hit[]>([])
  const [busy,setBusy]=useState(false)
  function open(){
    setRows([...surfaces.values()].flatMap(n=>n.fragments()))
    setQuery('');setHits([])
  }
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if (event.isComposing || document.querySelector('dialog[open]')) return
      if ((event.ctrlKey||event.metaKey) && event.shiftKey && event.key.toLowerCase()==='f') {
        event.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[surfaces])
  useEffect(()=>{
    setHits([])
    setBusy(false)
    if(!rows || !query.trim()) return
    const task=new AbortController()
    const options={signal:task.signal,limit:12}
    setBusy(true)
    const timer=setTimeout(async()=>{
      try{
        const quick=await hybrid().retrieve(query,rows,options)
        if (!task.signal.aborted) setHits(quick)
        const final=await runtime(topic).search.retrieve(query,rows,options)
        if (!task.signal.aborted) setHits(final)
      } catch { /* Interrupted by the next query. */ }
      finally {if(!task.signal.aborted) setBusy(false)}
    },180)
    return ()=>{clearTimeout(timer);task.abort()}
  },[rows,topic,query])
  function jump(hit:Hit){
    setRows(undefined)
    const surface=surfaces.get(hit.node)
    surface?.reveal()
    requestAnimationFrame(()=>surfaces.get(hit.node)?.locate(hit))
  }
  return <>
    <button title="查找画布 · Ctrl / ⌘ + Shift + F" aria-label="查找画布" onClick={open}><Icon name="find"/></button>
    {rows && createPortal(<Overlay name="查找画布" close={()=>setRows(undefined)}>
      <div className="local-find">
        <input autoFocus type="search" value={query} aria-label="查找关键词或概念" placeholder="查找关键词或概念…"
          onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
            if(e.key==='Enter' && !e.nativeEvent.isComposing && hits[0]) jump(hits[0])
          }}/>
        <small role="status">{busy?'正在本机查找…':!query.trim()?'检索本画布的正文和未合并分支':hits.length?'点击结果定位原文':'没有找到相关段落'}</small>
        {hits.map(hit=><button key={hit.node+':'+hit.id} onClick={()=>jump(hit)}>
          <small>{hit.label} · {hit.via==='keyword'?'关键词':hit.via==='semantic'?'语义相关':'关键词与语义'}</small>
          <span>{hit.text}</span>
        </button>)}
      </div>
    </Overlay>,document.body)}
  </>
}
