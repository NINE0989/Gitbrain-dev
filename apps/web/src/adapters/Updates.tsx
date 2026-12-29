import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import {inDsh} from './dsh.ts'

export const currentVersion=typeof document==='undefined'?'':document.documentElement.dataset.gbVersion||''
const repo='https://github.com/NINE0989/Gitbrain-dev/releases'
const key='gitbrain:plugin-updates:1'
const preference=key+':auto'
const day=86400000
type Status='idle'|'checking'|'success'|'failed'|'trial'
type State={auto:boolean;checked:number;next:string;ignored:string;status:Status}
const empty:State={auto:true,checked:0,next:'',ignored:'',status:'idle'}
const Context=createContext({state:empty,check:()=>{},toggle:()=>{}})
const valid=(v:unknown):v is string=>typeof v==='string' && /^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(v)
function restore():State{
  try{
    const auto=window.localStorage.getItem(preference)!=='off'
    const saved=JSON.parse(window.localStorage.getItem(key)||'null')
    if(saved?.current===currentVersion){
      const checked=Number.isFinite(saved.checked)&&saved.checked<=Date.now()?saved.checked:0
      return {auto,checked,next:valid(saved.next)?saved.next:'',
        ignored:valid(saved.ignored)?saved.ignored:'',status:checked?'success':'idle'}
    }
    return {...empty,auto}
  }catch{return empty}
}

function Upgrade({version}:{version:string}){
  const url=repo+'/download/dsh-v'+version+'/dsh-gitbrain-'+version+'.tgz'
  const [copy,setCopy]=useState<'ready'|'done'|'manual'>('ready')
  return <div className="gb-upgrade">
    <p>先导出重要文稿、备份画布。复制链接，在 dsh 卸载旧版，再将链接粘到「添加插件」上方输入框，保留默认安装源。</p>
    <div><button type="button" onClick={async()=>{
      try{await navigator.clipboard.writeText(url);setCopy('done')}catch{setCopy('manual')}
    }}>{copy==='done'?'已复制链接':'复制升级链接'}</button>
    <a href={repo+'/tag/dsh-v'+version} target="_blank" rel="noopener noreferrer">查看版本说明 ↗</a></div>
    {copy==='manual'&&<input aria-label="手动复制升级链接" value={url} readOnly onFocus={e=>e.currentTarget.select()}/>}
  </div>
}

export function UpdateCenter({children}:{children:ReactNode}){
  if(!inDsh||!valid(currentVersion))return children
  return <Monitor>{children}</Monitor>
}

function Monitor({children}:{children:ReactNode}){
  const [state,set]=useState(restore)
  const [expanded,expand]=useState(false)
  const active=useRef<AbortController|null>(null)
  async function check(){
    if(active.current)return
    const controller=active.current=new AbortController()
    set(s=>({...s,status:'checking'}))
    try{
      const response=await fetch('./updates',{headers:{'x-gitbrain':'panel'},
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])})
      const data=await response.json()
      if(controller.signal.aborted)return
      if(!response.ok||data.current!==currentVersion)throw Error()
      if(data.trial){set(s=>({...s,status:'trial',next:''}));return}
      if(!valid(data.latest)||typeof data.available!=='boolean')throw Error()
      set(s=>({...s,status:'success',checked:Date.now(),next:data.available?data.latest:''}))
    }catch{if(!controller.signal.aborted)set(s=>({...s,status:'failed'}))}
    finally{if(active.current===controller)active.current=null}
  }
  useEffect(()=>{
    try{window.localStorage.setItem(key,JSON.stringify({current:currentVersion,next:state.next,ignored:state.ignored,checked:state.checked}))}catch{}
  },[state])
  useEffect(()=>{
    if(!state.auto||state.status==='trial')return
    const due=()=>{if(!document.hidden&&Date.now()-state.checked>=day)void check()}
    const start=setTimeout(due,1500)
    const timer=setInterval(due,3600000)
    document.addEventListener('visibilitychange',due)
    return ()=>{clearTimeout(start);clearInterval(timer);document.removeEventListener('visibilitychange',due)}
  },[state.auto,state.checked,state.status==='trial'])
  useEffect(()=>()=>active.current?.abort(),[])
  // The preference belongs to this client across all workspace iframes.
  // Keep it separate from async results so a late response cannot overwrite it.
  useEffect(()=>{
    const client=window
    function sync(event:StorageEvent){
      if(event.key!==preference)return
      applyAuto(event.newValue!=='off')
    }
    client.addEventListener('storage',sync)
    return ()=>client.removeEventListener('storage',sync)
  },[])
  function toggle(){
    try{window.localStorage.setItem(preference,state.auto?'off':'on')}catch{}
    applyAuto(!state.auto)
  }
  function applyAuto(auto:boolean){
    active.current?.abort()
    active.current=null
    set(s=>({...s,auto,status:s.checked?'success':'idle'}))
  }
  const {next,ignored,auto}=state
  return <Context.Provider value={{state,check,toggle}}>
    {children}
    {auto&&next&&ignored!==next&&<aside className="gb-notice" aria-label="插件更新提醒">
      <div><strong role="status">GitBrain {next} 可用</strong>
        <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'收起':'如何升级'}</button>
        <button type="button" aria-label="忽略此版本" title="忽略此版本" onClick={()=>set(s=>({...s,ignored:next}))}>×</button>
      </div>
      {expanded&&<Upgrade version={next} key={next}/>}
    </aside>}
  </Context.Provider>
}

export function UpdateSettings(){
  const {state:{next,status,auto,checked},check,toggle}=useContext(Context)
  return <div className="display-settings gb-updates">
    <strong>GitBrain · {currentVersion}</strong>
    {status==='trial'?<p>独立试用模式不联网检查更新。</p>:<>
      <label><input type="checkbox" checked={auto} onChange={toggle}/>自动检查更新</label>
      <p>打开 GitBrain 时每天检查一次。仅向 GitHub 请求公开版本信息，不上传文稿和会话。升级由你确认。</p>
      <div role="status">{status==='checking'?'正在检查…':status==='failed'?'暂时无法检查更新，请稍后重试。':
        status==='idle'?'尚未检查':next?'发现新版本 '+next:'当前已是最新版'}
        {checked>0&&<small>上次成功检查　{new Date(checked).toLocaleString('zh-CN')}</small>}
      </div>
      {next&&<Upgrade key={next} version={next}/>}
      <button type="button" disabled={status==='checking'} onClick={check}>立即检查</button>
    </>}
  </div>
}
