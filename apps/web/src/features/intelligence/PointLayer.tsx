import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {resolvePoint,type KnowledgePage,type KnowledgePoint} from '@gitbrain/runtime'
import {QuotePreview,ReadingQuote} from '../document/QuotePreview.tsx'
import {Icon} from '../../icons.tsx'
import {Surfaces} from '../convergence/surfaces.ts'
import {TopicContext} from './client.ts'
import {library,linkPrefix,readTopic,type IndexedTopic} from './topics.ts'
import {PointPicker} from './PointPicker.tsx'
import {TopicIndex} from './TopicIndex.tsx'
import {preferenceEvent} from './preferences.ts'
import {cancelJump,connect,discover,jump,pendingPoint,pointChange,pointPrefix,refresh,
  requestPoint,textChange,unlink,type Hint,type PointRequest} from './points.ts'
import './points.css'

// Keep the first quote only in this tab, across in-app topic changes.
let saved:KnowledgePoint|undefined
export function PointLayer({hidden,exitMap}:{hidden:boolean;exitMap:()=>void}) {
  const id=useContext(TopicContext)
  const registry=useContext(Surfaces)
  const [anchor,remember]=useState(saved)
  const [picker,pick]=useState<{source:KnowledgePoint;target?:Hint}>()
  const [preview,peek]=useState<PointRequest>()
  const [graph,map]=useState(false)
  const [notice,report]=useState('')
  const [pages,setPages]=useState<KnowledgePage[]>([])
  const exit=useRef(exitMap)
  exit.current=exitMap
  function save(p?:KnowledgePoint) {saved=p;remember(p)}
  useEffect(()=>{
    if (!notice) return
    const timer=setTimeout(()=>report(''),2600)
    return ()=>clearTimeout(timer)
  },[notice])
  useEffect(()=>{
    let timer=0,job=new AbortController()
    let others:IndexedTopic[]|undefined
    const schedule=(e?:Event)=>{
      clearTimeout(timer)
      job.abort()
      job=new AbortController()
      const {signal}=job
      timer=window.setTimeout(async()=>{
        try {
          // During typing only refresh the current canvas. New tabs, saves and
          // removals in another window invalidate the remaining library.
          const cached=others
          const current=cached && await readTopic(id,signal)
          const topics=cached?(current?[current,...cached]:cached):await library(signal)
          if(signal.aborted) return
          others=topics.filter(t=>t.id!==id)
          const base=topics.find(t=>t.id===id)
          if(!base) {refresh([]);return}
          setPages(topics.flatMap(t=>t.pages))
          await discover(base,topics,signal,hints=>{if(!signal.aborted) refresh(hints)})
        } catch { /* Optional local suggestions never interrupt writing. */ }
      },e?.type===pointChange?20:720)
    }
    const storage=(e:StorageEvent)=>{
      if(!e.key || [linkPrefix,pointPrefix,'gitbrain:semantic','gitbrain:canvas:','gitbrain:recovery:','gitbrain:recent:']
        .some(k=>e.key!.startsWith(k))) {others=undefined;schedule()}
    }
    schedule()
    for(const type of [pointChange,textChange,preferenceEvent]) window.addEventListener(type,schedule)
    window.addEventListener('storage',storage)
    return ()=>{
      job.abort();clearTimeout(timer)
      for(const type of [pointChange,textChange,preferenceEvent]) window.removeEventListener(type,schedule)
      window.removeEventListener('storage',storage)
    }
  },[id])
  useEffect(()=>{
    if(hidden) {peek(undefined);return}
    function request(e:Event) {
      const info=(e as CustomEvent<PointRequest>).detail
      if(info.rect) {if(!anchor) peek(info);return}
      peek(undefined)
      pick(anchor?{source:anchor,target:{from:anchor,to:info.source,via:'手动'}}:info)
    }
    window.addEventListener(requestPoint,request)
    return ()=>window.removeEventListener(requestPoint,request)
  },[hidden,anchor])
  useEffect(()=>{
    let frame=0
    function locate(){
      const p=pendingPoint(id)
      if(!p) return
      exit.current()
      const start=performance.now()
      function follow(){
        if(!p || !pendingPoint(id)) return
        const surface=registry.get(p.node)
        if(!surface && performance.now()-start<3200) {frame=requestAnimationFrame(follow);return}
        cancelJump()
        if(!surface) {report('未找到对应节点。');return}
        const parts=surface.fragments().filter(f=>/^\d+$/.test(f.id))
        const text=parts.map(f=>f.text).join('\n')
        const range=resolvePoint(p,[{topic:id,node:p.node,title:'',text}])
        if(!range) {report('原文已变化，未能定位。');return}
        const index=text.slice(0,range.start).split('\n').length-1
        let line=0
        const hit=parts.find(part=>{line+=part.text.split('\n').length;return line>index})
        if(hit) {
          surface.reveal()
          const offset=range.start-parts.slice(0,parts.indexOf(hit)).reduce((n,row)=>n+row.text.length+1,0)
          frame=requestAnimationFrame(()=>registry.get(p.node)?.locate(hit,offset))
        }
      }
      frame=requestAnimationFrame(follow)
    }
    locate()
    window.addEventListener('gitbrain:jump-point',locate)
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('gitbrain:jump-point',locate)}
  },[id,registry])
  const close=()=>peek(undefined)
  function done(){save();close();pick(undefined);report('已建立双链')}
  return <>
    {anchor && !hidden && !picker && <div className="point-pin">
      <Icon name="links" size={17}/><span>已选「<QuotePreview text={anchor.quote}/>」 · 划选另一处后点关联</span>
      <button aria-label="取消关联起点" onClick={()=>save()}><Icon name="close" size={16}/></button>
    </div>}
    {preview?.rect && preview.matches?.length && !hidden?
      <PointPreview rect={preview.rect} matches={preview.matches} pages={pages} close={close} done={done}
        edit={target=>{close();pick({source:target.from,target})}} graph={()=>{close();map(true)}}/>:null}
    {picker && <PointPicker {...picker} pin={()=>{save(picker.source);pick(undefined)}} close={()=>pick(undefined)} done={done}/>}
    {graph && <TopicIndex graph initial={id} close={()=>map(false)}/>}
    {notice && <div className="point-confirmation" role="status">{notice}
      {notice==='已建立双链' && <button onClick={()=>{report('');map(true)}}>查看图谱</button>}</div>}
  </>
}

function PointPreview({matches,rect,pages,close,done,edit,graph}:{
  matches:Hint[];rect:DOMRect;pages:KnowledgePage[];close:()=>void;done:()=>void;edit:(item:Hint)=>void;graph:()=>void
}) {
  const [i,step]=useState(0)
  const item=matches[i]??matches[0]!
  const target=resolvePoint(item.to,pages)
  const el=useRef<HTMLDivElement>(null)
  const [error,warn]=useState('')
  const task=useRef<AbortController|null>(null)
  useLayoutEffect(()=>{
    const box=el.current!
    const edge=document.querySelector('.board')?.getBoundingClientRect().left??0
    box.style.left=Math.max(edge+8,Math.min(innerWidth-box.offsetWidth-8,rect.left+rect.width/2-box.offsetWidth/2))+'px'
    box.style.top=Math.max(8,rect.top-box.offsetHeight>70?rect.top-box.offsetHeight-7:Math.min(innerHeight-box.offsetHeight-8,rect.bottom+7))+'px'
  })
  useEffect(()=>{
    function outside(e:Event){if(!el.current?.contains(e.target as Node)) close()}
    function key(){close()}
    function move(e:PointerEvent) {
      if(!el.current||el.current.contains(e.target as Node)) return
      const {clientX:x,clientY:y}=e
      const inside=[rect,el.current.getBoundingClientRect()].some(r=>x>=r.left-18&&x<=r.right+18&&y>=r.top-15&&y<=r.bottom+15)
      if(!inside) close()
    }
    document.addEventListener('pointermove',move)
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('keydown',key)
    window.addEventListener('gitbrain:camera',key)
    window.addEventListener('scroll',outside,true)
    return ()=>{
      task.current?.abort()
      document.removeEventListener('pointermove',move)
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('keydown',key)
      window.removeEventListener('gitbrain:camera',key)
      window.removeEventListener('scroll',outside,true)
    }
  },[rect])
  async function accept() {
    task.current?.abort()
    const controller=new AbortController()
    task.current=controller
    try {
      if(item.id) {unlink(item.id);close();return}
      await connect(item,controller.signal)
      if(!controller.signal.aborted) done()
    } catch {if(!controller.signal.aborted) warn('原文或存储已变动，请重新尝试。')}
  }
  return createPortal(<div ref={el} className="point-preview" role="dialog" aria-label="知识关联">
    <div className="line"><Icon name="links" size={16}/><small>{item.id?'已关联':'可能相关'} · {item.verdict?.relation??item.via}</small>
      {matches.length>1 && <button onClick={()=>step((i+1)%matches.length)}>{i+1}/{matches.length} ›</button>}
      <button aria-label="关闭知识关联" onClick={close}><Icon name="close" size={14}/></button></div>
    <button className="point-target" onClick={()=>{close();jump(item.to)}}>
      <strong><QuotePreview text={target?.page.title??''}/> ↗</strong>
      <span><ReadingQuote text={item.to.quote} start={target?.start} runs={target?.page.runs}/></span>
    </button>
    {error && <p role="alert">{error}</p>}
    <div className="point-actions">
      <button onClick={()=>item.id?graph():edit(item)}>{item.id?'查看图谱':'核对原文'}</button>
      <button className={item.id?'':'point-primary'} onClick={()=>void accept()}>{item.id?'解除关联':'建立双链'}</button>
    </div>
  </div>,document.body)
}
