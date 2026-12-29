import {useEffect, useRef, useState} from 'react'
import {DisplaySettings} from '../../DisplaySettings.tsx'
import {Icon} from '../../icons.tsx'
import {QuotePreview} from '../document/QuotePreview.tsx'
import {TopicIndex} from '../intelligence/TopicIndex.tsx'
import {recent, type RecentTopic} from './recent.ts'
import './sidebar.css'

import {inDsh,backToChat} from '../../adapters/dsh.ts'
import {ToolbarSwitch} from '../../adapters/DshSettings.tsx'

const widthKey='gitbrain:sidebar-width'
const minWidth=220
function savedWidth() {
  try {
    const value=Number(localStorage.getItem(widthKey))
    if (value>=minWidth && value<=460) return value
  } catch { /* Storage may be disabled. */ }
}

function History({active,close}:{active:string;close:()=>void}) {
  const [query,setQuery]=useState('')
  const [items,setItems]=useState(recent)
  useEffect(()=>{
    const refresh=(event:StorageEvent)=>{
      if (!event.key || event.key.startsWith('gitbrain:recent:')) setItems(recent())
    }
    window.addEventListener('storage',refresh)
    const changed=()=>setItems(recent())
    window.addEventListener('gitbrain:recent',changed)
    return ()=>{
      window.removeEventListener('storage',refresh)
      window.removeEventListener('gitbrain:recent',changed)
    }
  },[])
  const needle=query.trim().normalize('NFKC').toLowerCase()
  const matches=(row:RecentTopic)=>row.title.normalize('NFKC').toLowerCase().includes(needle)
  const mine=items.filter(row=>row.id!=='demo' && matches(row))
  const demo=items.find(row=>row.id==='demo' && matches(row))
  return <>
    <label className="gb-history-search">
      <Icon name="find" size={18}/>
      <input type="search" aria-label="搜索历史话题" placeholder="搜索话题" value={query}
        onChange={e=>setQuery(e.currentTarget.value)}/>
    </label>
    <div className="gb-history">
      <section aria-labelledby="gb-recent-mine">
        <h3 id="gb-recent-mine">{needle?'搜索结果':'最近话题'}</h3>
        {!mine.length && (!needle || !demo) && <p>{needle?'没有找到匹配的话题。':'还没有自己的话题。'}</p>}
        {mine.map(row=><a key={row.id} href={'#'+row.id} title={row.title} onClick={close}
          aria-current={active===row.id?'page':undefined}>
          <span className="gb-topic-title"><QuotePreview text={row.title}/></span>
        </a>)}
      </section>
      {demo && <section className="gb-topics-demo" aria-labelledby="gb-recent-demo">
        <h3 id="gb-recent-demo">示例文稿</h3>
        <a href="#demo" title={demo.title} aria-current={active==='demo'?'page':undefined} onClick={close}
          aria-label={'示例文稿：'+demo.title+'（无需配置模型）'}>
          <Icon name="page" size={18}/>
          <span className="gb-example-copy">
            <span className="gb-topic-title"><QuotePreview text={demo.title}/></span>
            <small>无需配置模型</small>
          </span>
        </a>
      </section>}
    </div>
  </>
}

// The navigation lives outside the transformed canvas. Hash changes keep
// going through Topics so switching workspaces respects the draft guard.
export function Sidebar({active}:{active:string}) {
  const [open,setOpen]=useState(false)
  const [preferred,setPreferred]=useState(savedWidth)
  const [viewport,setViewport]=useState(window.innerWidth)
  const drag=useRef<{id:number;origin:number;start:number;previous?:number}|undefined>(undefined)
  const maxWidth=Math.min(460,Math.max(minWidth,viewport-530))
  const clamp=(value:number)=>Math.round(Math.min(maxWidth,Math.max(minWidth,value)))
  const width=clamp(preferred??Math.min(294,Math.max(230,viewport*.22)))
  function saveWidth(value?:number) {
    setPreferred(value)
    try {
      if (value===undefined) localStorage.removeItem(widthKey)
      else localStorage.setItem(widthKey,String(value))
    } catch { /* The preference still applies until reload. */ }
  }
  useEffect(()=>{
    const resize=()=>setViewport(window.innerWidth)
    window.addEventListener('resize',resize)
    return ()=>window.removeEventListener('resize',resize)
  },[])
  const [graph,setGraph]=useState(false)
  const toggle=useRef<HTMLButtonElement>(null)
  const label=open?'收起侧边栏':'打开侧边栏'
  const close=()=>setOpen(false)
  useEffect(()=>{
    if(!open) return
    function escape(e:KeyboardEvent) {
      if(e.key!=='Escape' || e.isComposing || document.querySelector('dialog[open]')) return
      if(!(e.target instanceof Element && e.target.closest('#gb-sidebar,.gb-sidebar-trigger')) &&
        !matchMedia('(max-width:759px)').matches) return
      e.stopPropagation()
      close()
      toggle.current?.focus({preventScroll:true})
    }
    window.addEventListener('keydown',escape,true)
    return ()=>window.removeEventListener('keydown',escape,true)
  },[open])
  return <>
    <div className="brand gb-brand">
      <button type="button" ref={toggle} className="gb-sidebar-trigger" title={label} aria-label={label}
        aria-expanded={open} aria-controls="gb-sidebar" onClick={()=>setOpen(v=>!v)}>
        <Icon name="panel" size={22}/>
      </button>
      <b>GitBrain</b>
      {inDsh && !!active && <>
        <button className="dsh-back" aria-label="返回 dsh 聊天" title="返回 dsh 聊天" onClick={backToChat}><Icon name="chat" size={19}/></button>
        {!open && <ToolbarSwitch key={active}/>}
      </>}
    </div>
    <aside id="gb-sidebar" aria-label="侧边栏" className="gb-sidebar" hidden={!open}
      style={{width:viewport>=760?width:undefined}}>
      <div className="gb-sidebar-body">
        <a href="#" aria-label="返回首页" title="返回首页" aria-current={!active?'page':undefined} onClick={close}>
          <Icon name="home" size={19}/>首页
        </a>
        <button onClick={()=>{close();setGraph(true)}}><Icon name="links" size={19}/>知识图谱</button>
        {open && <History active={active} close={()=>{if(matchMedia('(max-width:759px)').matches)close()}}/>}
        <DisplaySettings onOpen={close}/>
      </div>
      {open && viewport>=760 && <div role="separator" aria-label="调整侧边栏宽度" tabIndex={0}
        aria-orientation="vertical" aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={width}
        className="gb-sidebar-resize" title="拖动调整宽度，双击恢复默认"
        onDoubleClick={()=>saveWidth()}
        onKeyDown={e=>{
          const next={ArrowLeft:width-10,ArrowRight:width+10,Home:minWidth,End:maxWidth}
          if (!(e.key in next)) return
          e.preventDefault()
          saveWidth(clamp(next[e.key as keyof typeof next]))
        }}
        onPointerDown={e=>{
          if(e.button!==0 || !e.isPrimary) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current={id:e.pointerId,origin:e.clientX,start:width,previous:preferred}
        }}
        onPointerMove={e=>{
          const d=drag.current
          if (d?.id===e.pointerId) setPreferred(clamp(d.start+e.clientX-d.origin))
        }}
        onPointerUp={e=>{
          const d=drag.current
          if (d?.id!==e.pointerId) return
          drag.current=undefined
          if (e.clientX!==d.origin) saveWidth(clamp(d.start+e.clientX-d.origin))
          else setPreferred(d.previous)
        }}
        onLostPointerCapture={()=>{
          if (drag.current) setPreferred(drag.current.previous)
          drag.current=undefined
        }}
      />}
    </aside>
    {graph && <TopicIndex graph initial={active || undefined} close={()=>setGraph(false)}/>}
  </>
}
