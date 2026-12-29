import {currentVersion} from './Updates.tsx'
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
      if(!(e.target instanceof Element && e.target.closest('.actions,.dsh-more')))setExpanded(false)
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
  const [trial,setTrial]=useState(false)
  const [model,setModel]=useState('正在读取默认模型…')
  useEffect(()=>{
    const abort=new AbortController()
    fetch('./model',{signal:abort.signal}).then(async response=>{
      if(!response.ok) throw Error()
      const info=await response.json()
      setTrial(info.trial===true)
      setModel(info.trial?'本地预设回答 · 校园夜班车和试用条款':info.provider+' / '+info.model)
    }).catch(()=>{if(!abort.signal.aborted)setModel('无法读取，请检查 dsh 配置')})
    return ()=>abort.abort()
  },[])
  return <div className="display-settings">
    <strong>dsh 默认模型</strong><p>{model}</p>
    {trial?<p>当前为独立试用配置，回答来自预设案例。请勿登录、修改模型或输入个人资料。需要实际写作时，在常用 dsh 中安装插件。</p>:<p>在 dsh 设置中切换默认模型。起稿、续写、追问、收束和主动选择「模型判断」会发送所需文稿片段，可能计费。此面板不使用聊天工具或联网搜索。</p>}
    <p>文稿和版本保存在当前浏览器及 dsh 地址下。换设备、地址或清理站点数据前，请先导出重要文稿。</p>
    <details className="gb-credits">
      <summary>关于 GitBrain · {currentVersion}</summary>
      <p>© GitBrain 项目组 · 网络应用开发第四组<br/>NINE0989 牵头设计与 Web 本体开发。cxy5721 负责节点排布，Reaor 负责 dsh 与首页，Unburnt 负责 ChatGPT 方向与编辑器。</p>
      <p>欢迎学习和演示。引用时请注明作者与原项目，改编分发或商用请先联系项目组。</p>
      <a href="https://github.com/NINE0989/Gitbrain-dev" target="_blank" rel="noopener noreferrer">项目与贡献记录 ↗</a>
      <a href="./assets/THIRD-PARTY.txt" target="_blank" rel="noopener noreferrer">第三方许可 ↗</a>
    </details>
  </div>
}
