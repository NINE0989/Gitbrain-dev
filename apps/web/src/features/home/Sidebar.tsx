import {useContext, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {DisplaySettings} from '../../DisplaySettings.tsx'
import {Icon} from '../../icons.tsx'
import {QuotePreview} from '../document/QuotePreview.tsx'
import {TopicContext} from '../intelligence/client.ts'
import {TopicIndex} from '../intelligence/TopicIndex.tsx'
import {recent, type RecentTopic} from './recent.ts'
import './sidebar.css'

const inDsh=document.documentElement.dataset.dsh==='true'

function History({active,close}:{active:string;close:()=>void}) {
  const [query,setQuery]=useState('')
  const [items,setItems]=useState(recent)
  useEffect(()=>{
    const refresh=(event:StorageEvent)=>{
      if (!event.key || event.key.startsWith('gitbrain:recent:')) setItems(recent())
    }
    window.addEventListener('storage',refresh)
    return ()=>window.removeEventListener('storage',refresh)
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
export function Sidebar() {
  const active=useContext(TopicContext)
  const [open,setOpen]=useState(false)
  const [graph,setGraph]=useState(false)
  const drawer=useRef<HTMLDialogElement>(null)
  const close=()=>setOpen(false)
  useLayoutEffect(()=>{
    if (!open) return
    const dialog=drawer.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[open])
  return <>
    <button type="button" className="gb-sidebar-trigger" title="打开侧边栏" aria-label="打开侧边栏"
      aria-expanded={open} aria-controls="gb-sidebar" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Icon name="panel" size={22}/>
    </button>
    {createPortal(<dialog id="gb-sidebar" aria-label="侧边栏" className="gb-sidebar" ref={drawer}
      onCancel={event=>{event.preventDefault();close()}}
      onClick={event=>{if (event.target===event.currentTarget) close()}}>
      <div className="gb-sidebar-body">
        <div className="gb-sidebar-brand">
          <button aria-label="收起侧边栏" title="收起侧边栏" onClick={close}><Icon name="panel" size={22}/></button>
          GitBrain
        </div>
        <a href="#" aria-label="返回首页" title="返回首页" aria-current={!active?'page':undefined} onClick={close}>
          <Icon name="home" size={19}/>首页
        </a>
        {!inDsh && <button onClick={()=>{close();setGraph(true)}}><Icon name="links" size={19}/>知识图谱</button>}
        {open && <History active={active} close={close}/>}
        <DisplaySettings onOpen={close}/>
      </div>
    </dialog>,document.body)}
    {graph && <TopicIndex graph initial={active || undefined} close={()=>setGraph(false)}/>}
  </>
}
