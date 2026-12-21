import { PasteBridge } from './features/bridge/PasteBridge.tsx'
import {defaultInstruction,useMedia} from './features/media/useMedia.tsx'
import type {Attachment} from '@gitbrain/runtime'
import { DisplaySettings } from './DisplaySettings.tsx'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './icons.tsx'
import { localDocument, type Version } from './store.ts'
import { Overlay } from './features/document/Panels.tsx'
import { QuotePreview } from './features/document/QuotePreview.tsx'
import { excerptTitle } from './features/document/markdown.ts'
import { cleanTitle, seed, title, unsaved } from './features/document/workspace.ts'

type Topic = { id: string; title: string; time: number }
export type Workspace = { id: string; doc: ReturnType<typeof localDocument>; initial: Version[]; prompt: string; takeFiles?:()=>Attachment[] }
const prefix = 'gitbrain:recent:'
export function remember(id:string, value:string) {
  try { localStorage.setItem(prefix+id, JSON.stringify({ id, title: cleanTitle(value), time: Date.now() })) }
  catch { /* The document still has a direct address. */ }
}
function recent() {
  const rows:Topic[] = []
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) {
      const row:Topic = JSON.parse(localStorage.getItem(key)!)
      if (row && key === prefix + row.id && typeof row.title === 'string') rows.push(row)
    }
  } catch { /* Keep the example accessible. */ }
  if (!rows.some(row=>row.id==='demo')) rows.push({ id:'demo', title, time:0 })
  return rows.sort((a,b)=>b.time-a.time)
}

function Wave() {
  return <svg className="wave" viewBox="0 0 340 112" fill="none" aria-hidden="true">
    <defs><linearGradient id="ink" x1="0%" x2="100%">
      <stop stopColor="#bbb" stopOpacity="0"/><stop offset=".25" stopColor="#888"/>
      <stop offset=".52" stopColor="#333"/><stop offset=".78" stopColor="#888"/>
      <stop offset="1" stopColor="#bbb" stopOpacity="0"/>
    </linearGradient></defs>
    {Array.from({length:32},(_,i)=>{
      const t=i/31
      return <path key={i} stroke="url(#ink)" strokeWidth=".95" strokeOpacity=".63"
        d={`M0 ${64-t*15} C65 ${65+t*16} 75 ${-84+t*185} 162 ${52+t*15} S260 ${48-117*t} 340 ${54+t*16}`}/>
    })}
  </svg>
}
function Home({ open }: { open:(question:string,files:Attachment[])=>void }) {
  const [value,setValue] = useState('')
  const field=useRef<HTMLTextAreaElement>(null)
  const media=useMedia(field,setValue)
  const canSend=!!(value.trim() || media.files.length) && !media.busy
  function send() {
    if (canSend) open(value.trim() || defaultInstruction,media.files)
  }
  const [show,setShow] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const outside = (e:PointerEvent) => { if (!menu.current?.contains(e.target as Node)) setShow(false) }
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[])
  return <div className="home" onKeyDown={e=>{ if (e.key==='Escape') setShow(false) }}>
    <PasteBridge/>
    <header>
      <div className="brand"><span><Icon name="branch" size={21}/></span>GitBrain</div>
      <div className="recent" ref={menu}>
        <button aria-expanded={show} onClick={()=>setShow(!show)}><Icon name="history"/>最近话题<Icon name="down" size={14}/></button>
        {show && <div className="topics">{recent().map(row=>
          <a key={row.id} href={'#'+row.id}><Icon name="page"/><span><QuotePreview text={row.title}/></span></a>)}</div>}
      </div>
      <DisplaySettings/>
    </header>
    <main>
      <Wave/>
      <div className="prompt-entry">
        <textarea ref={field} autoFocus rows={1} aria-label="开启话题" aria-describedby="input-help"
          enterKeyHint="send" value={value} onChange={e=>setValue(e.target.value)} onPaste={media.paste}
          onKeyDown={e=>{
            if (e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229) {
              e.preventDefault()
              send()
            }
          }}/>
        {!value && <span className="prompt-hint" aria-hidden="true">在这里输入你的想法</span>}
      </div>
      {media.shelf}
      <div className="input-help" id="input-help">
        {media.buttons}
        <span><kbd>Enter ↵</kbd>发送</span>
        <span><kbd>Shift</kbd> + <kbd>Enter</kbd>换行</span>
        <button className="home-send primary" aria-label="发送话题" onClick={send} disabled={!canSend}><Icon name="arrow" size={19}/></button>
      </div>
    </main>
  </div>
}

export function Topics({ children }: { children:(workspace:Workspace)=>ReactNode }) {
  const [destination,setDestination]=useState<string>()
  useEffect(()=>{
    function warn(event:BeforeUnloadEvent) {
      if (!unsaved.size) return
      event.preventDefault()
      event.returnValue=true
    }
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[])
  const [id,setId] = useState(location.hash.slice(1))
  const [data,setData] = useState<Workspace>()
  const [error,setError] = useState(false)
  const pending = useRef<{id:string; prompt:string;files:Attachment[]} | null>(null)
  useEffect(()=>{
    const change = () => {
      const next=location.hash.slice(1)
      if (next===id) return
      if (id && unsaved.size) {
        history.replaceState(null,'','#'+id)
        setDestination(next)
        return
      }
      setId(next)
      window.scrollTo(0,0)
    }
    window.addEventListener('hashchange',change)
    return ()=>window.removeEventListener('hashchange',change)
  },[id])
  useEffect(()=>{
    setData(undefined)
    setError(false)
    const incoming=pending.current?.id===id ? pending.current : undefined
    const prompt=incoming?.prompt ?? ''
    const takeFiles=()=>incoming?.files.splice(0) ?? []
    pending.current = null
    if (!id) return
    if (id!=='demo' && !/^[a-f0-9-]{36}$/.test(id)) { setError(true); return }
    const doc = id==='demo' ? localDocument(seed) : localDocument('', 'gitbrain-topic-'+id, {
      title: excerptTitle(prompt===defaultInstruction && incoming?.files[0]?incoming.files[0].name:prompt,32),
      body:{type:'doc',content:[{type:'paragraph'}]}
    })
    let live = true
    doc.history().then(initial=>{ if (live) setData({id,doc,initial,prompt,takeFiles}) })
      .catch(()=>{ if (live) setError(true) })
    return ()=>{ live=false; void doc.close().catch(()=>{}) }
  },[id])
  if (!id) return <Home open={(prompt,files)=>{
    const id = crypto.randomUUID()
    pending.current = { id, prompt, files:files.slice() }
    location.hash = id
  }}/>
  if (error) return <p role="alert">无法打开本地文稿。<a href="#">返回首页</a></p>
  if (data?.id!==id) return null
  const stay=()=>setDestination(undefined)
  return <>{children(data)}
    {destination!==undefined && <Overlay name="离开当前画布？" close={stay}>
      <p>有节点尚未保存版本。离开将停止生成，草稿会保留在本机。需要保存版本时，请先返回画布。</p>
      <div className="line bottom">
        <button onClick={()=>{
          history.replaceState(null,'','#'+destination)
          setId(destination)
          unsaved.clear()
          stay()
        }}>保留草稿离开</button>
        <button className="primary" onClick={stay}>继续编辑</button>
      </div>
    </Overlay>}
  </>
}
