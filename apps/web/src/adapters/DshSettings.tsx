import {createPortal} from 'react-dom'
import {useEffect,useRef,useState} from 'react'
// Keep primary navigation and save available in a narrow host pane.
export function ToolbarSwitch(){
  const [expanded,setExpanded]=useState(false)
  const trigger=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(!expanded)return
    const escape=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){setExpanded(false);trigger.current?.focus()}
    }
    const outside=(e:PointerEvent)=>{
      if(!trigger.current?.closest('.actions')?.contains(e.target as Node))setExpanded(false)
    }
    document.addEventListener('keydown',escape)
    document.addEventListener('pointerdown',outside)
    return ()=>{
      document.removeEventListener('keydown',escape)
      document.removeEventListener('pointerdown',outside)
    }
  },[expanded])
  return <button type="button" className="dsh-more" ref={trigger} aria-expanded={expanded}
    aria-label={expanded?'收起文稿工具':'更多文稿工具'} onClick={()=>setExpanded(!expanded)}>
    <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true">
      {expanded?<path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.7"/>:
        [4,10,16].map(cx=><circle key={cx} cx={cx} cy="10" r="1.6"/>)}
    </svg>
  </button>
}

export function DshSettings(){
  const [model,setModel]=useState('正在读取默认模型…')
  useEffect(()=>{
    const abort=new AbortController()
    fetch('./model',{signal:abort.signal}).then(async response=>{
      if(!response.ok) throw Error()
      const info=await response.json()
      setModel(info.provider+' / '+info.model)
    }).catch(()=>{if(!abort.signal.aborted)setModel('无法读取，请检查 dsh 配置')})
    return ()=>abort.abort()
  },[])
  return <div className="display-settings">
    <strong>dsh 默认模型</strong><p>{model}</p>
    <p>在 dsh 设置中切换默认模型。起稿、续写、追问和收束会发送所需文稿片段，可能计费。此面板不使用聊天工具或联网搜索。</p>
    <p>文稿和版本保存在当前浏览器及 dsh 地址下。换设备、地址或清理站点数据前，请先导出重要文稿。</p>
  </div>
}

// The integration branch can take the panel and the homepage in either order.
// Only the original Web composer needs the extra host actions below.
export function PanelStart(){
  const [target,setTarget]=useState<Element|null>(null)
  const [model,setModel]=useState('dsh 默认模型 · 可能计费')
  useEffect(()=>{
    const main=document.querySelector('.home:not(.gb-home) main')
    if(!main)return
    setTarget(main)
    const controller=new AbortController()
    fetch('./model',{signal:controller.signal}).then(r=>r.json()).then(info=>{
      if(info.trial)setModel('本地试用 · 预设回答')
    }).catch(()=>{})
    return ()=>controller.abort()
  },[])
  return target && createPortal(<div className="dsh-start">
    <span className="gb-model">{model}</span>
    <button onClick={()=>{location.hash=crypto.randomUUID()}}>空白写作</button>
  </div>,target)
}
