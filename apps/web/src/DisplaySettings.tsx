import { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { IntelligenceSettings } from './features/intelligence/Settings.tsx'
import { ModelSettings } from './ModelSettings.tsx'
import { backToChat, inDsh } from './adapters/dsh.ts'
import { DshSettings, PanelStart, ToolbarSwitch } from './adapters/DshSettings.tsx'
import { Archive } from './adapters/Archive.tsx'
import { Icon } from './icons.tsx'
import { Overlay } from './features/document/Panels.tsx'

const key='gitbrain:display:1'
const defaults={reading:20,ui:16}
type Sizes=typeof defaults
function readSizes():Sizes {
  try {
    const data=JSON.parse(localStorage.getItem(key) || '{}')
    function valid(n:number,max:number) {return Number.isInteger(n) && n>=14 && n<=max}
    return {reading:valid(data.reading,26)?data.reading:defaults.reading,
      ui:valid(data.ui,20)?data.ui:defaults.ui}
  } catch {return defaults}
}

function SizeControl({name,value,max,change}:{
  name:string;value:number;max:number;change:(value:number)=>void
}) {
  return <div className="size-control">
    <div className="line"><span>{name}</span><output>{value} px</output></div>
    <div className="line size-input">
      <button aria-label={'减小'+name} disabled={value<=14} onClick={()=>change(value-1)}>−</button>
      <input aria-label={name} type="range" min={14} max={max} step={1} value={value}
        aria-valuetext={value+' 像素'} onChange={e=>change(e.currentTarget.valueAsNumber)}/>
      <button aria-label={'增大'+name} disabled={value>=max} onClick={()=>change(value+1)}>+</button>
    </div>
  </div>
}

export function DisplaySettings() {
  const [sizes,setSizes]=useState(readSizes)
  const [open,setOpen]=useState(false)
  const [tab,setTab]=useState<'display'|'model'|'intelligence'|'archive'>('display')
  const [failed,setFailed]=useState(false)
  useLayoutEffect(()=>{
    const style=document.documentElement.style
    style.setProperty('--reading-size',sizes.reading+'px')
    style.setProperty('--ui-size',sizes.ui+'px')
  },[sizes])
  useLayoutEffect(()=>{
    function sync(e:StorageEvent) {
      if (e.key===key || e.key===null) setSizes(readSizes())
    }
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[])
  function change(next:Sizes) {
    setSizes(next)
    try {
      localStorage.setItem(key,JSON.stringify(next))
      setFailed(false)
    } catch {setFailed(true)}
  }
  const close=()=>setOpen(false)
  return <>
    {inDsh && !location.hash.slice(1) && <PanelStart/>}
    {inDsh && location.hash.slice(1) && <button className="dsh-back" aria-label="返回 dsh 聊天" title="返回 dsh 聊天" onClick={backToChat}><Icon name="chat"/></button>}
    {inDsh && location.hash.slice(1) && <ToolbarSwitch/>}
    <button className="settings-button" aria-label="设置" title="设置" aria-haspopup="dialog"
      onClick={()=>{setTab("display");setOpen(true)}}><Icon name="settings" size={20}/></button>
    {open && createPortal(<Overlay name="设置" close={close}>
      <nav className="settings-nav" aria-label="设置分类">
        <button aria-pressed={tab==='display'} onClick={()=>setTab('display')}><Icon name="sliders"/>显示设置</button>
        <button aria-pressed={tab==='model'} onClick={()=>setTab('model')}><Icon name="layers"/>模型配置</button>
        {inDsh && <button aria-pressed={tab==='archive'} onClick={()=>setTab('archive')}><Icon name="save"/>画布备份</button>}
        {!inDsh && <button aria-pressed={tab==='intelligence'} onClick={()=>setTab('intelligence')}><Icon name="spark"/>智能辅助</button>}
      </nav>
      {tab==='archive'?<Archive topic={location.hash.slice(1)} onOpen={close}/> : tab==='intelligence' ? <IntelligenceSettings/> : tab==='model' ? (inDsh?<DshSettings/>:<ModelSettings/>) : <div className="display-settings">
        <div className="type-preview">
          <strong>从一个问题开始</strong>
          <p>选中文字，按 <mark>Enter</mark> 即可查看解释。</p>
        </div>
        <SizeControl name="正文字号" value={sizes.reading} max={26}
          change={reading=>change({...sizes,reading})}/>
        <SizeControl name="界面字号" value={sizes.ui} max={20}
          change={ui=>change({...sizes,ui})}/>
        {failed && <p role="alert">浏览器未能保存设置，此次调整仅临时生效。</p>}
        <div className="line settings-end">
          <button onClick={()=>change(defaults)}>恢复默认</button>
          <button className="primary" onClick={close}>完成</button>
        </div>
      </div>}
    </Overlay>,document.body)}
  </>
}
