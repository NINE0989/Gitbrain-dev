import { useEffect, useRef, useState, type ReactNode } from 'react'
import { localDocument, type Version } from './store.ts'
import { Overlay } from './features/document/Panels.tsx'
import { excerptTitle } from './features/document/markdown.ts'
import { cleanTitle, seed, title, unsaved } from './features/document/workspace.ts'
import { HomeView } from './features/home/Home.tsx'
import { HomeHandoff, type HandoffPhase } from './features/home/HomeHandoff.tsx'

type Topic = { id: string; title: string; time: number }
export type Workspace = { id: string; doc: ReturnType<typeof localDocument>; initial: Version[]; prompt: string }
type Handoff = { id: string; title: string; phase: HandoffPhase }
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
  const pending = useRef<{id:string; prompt:string} | null>(null)
  // The handoff belongs to Topics, which stays mounted while the Home view
  // unmounts. `handoffRef` mirrors the state so the submit lock and the
  // navigation handlers see it synchronously, before React re-renders.
  const [handoff,setHandoffState] = useState<Handoff | null>(null)
  const handoffRef = useRef<Handoff | null>(null)
  const opening = useRef(false)

  function setHandoff(next: Handoff | null) {
    handoffRef.current = next
    setHandoffState(next)
  }
  function fail() {
    setError(true)
    if (handoffRef.current) {
      handoffRef.current = null
      setHandoffState(null)
    }
    opening.current = false
  }

  useEffect(()=>{
    const change = () => {
      const next=location.hash.slice(1)
      if (next===id) return
      if (id && unsaved.size) {
        history.replaceState(null,'','#'+id)
        setDestination(next)
        return
      }
      // Any navigation that is not our own new topic ends a pending handoff
      // (browser back, a recent topic, an imported excerpt).
      if (handoffRef.current && handoffRef.current.id !== next) {
        handoffRef.current = null
        setHandoffState(null)
        opening.current = false
      }
      setId(next)
      window.scrollTo(0,0)
    }
    window.addEventListener('hashchange',change)
    return ()=>window.removeEventListener('hashchange',change)
  },[id])
  useEffect(()=>{
    if (id) return
    opening.current = false
    if (handoffRef.current) { handoffRef.current = null; setHandoffState(null) }
  },[id])
  useEffect(()=>{
    setData(undefined)
    setError(false)
    const prompt = pending.current?.id === id ? pending.current.prompt : ''
    pending.current = null
    if (!id) return
    if (id!=='demo' && !/^[a-f0-9-]{36}$/.test(id)) { fail(); return }
    const doc = id==='demo' ? localDocument(seed) : localDocument('', 'gitbrain-topic-'+id, {
      title: excerptTitle(prompt,32),
      body:{type:'doc',content:[{type:'paragraph'}]}
    })
    let live = true
    doc.history().then(initial=>{ if (live) setData({id,doc,initial,prompt}) })
      .catch(()=>{ if (live) fail() })
    return ()=>{ live=false; void doc.close().catch(()=>{}) }
  },[id])
  // Reveal only after the Board with this exact id has committed and painted.
  // Two frames: the first rAF follows the commit, the second follows its paint.
  useEffect(()=>{
    const current = handoff
    if (!current || current.phase !== 'holding' || error || data?.id !== current.id) return
    let first = 0, second = 0, cancelled = false
    first = requestAnimationFrame(()=>{
      second = requestAnimationFrame(()=>{
        if (cancelled) return
        const active = handoffRef.current
        if (!active || active.id !== current.id) return
        const reduce = typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        if (reduce) {
          handoffRef.current = null
          setHandoffState(null)
          opening.current = false
        } else {
          setHandoff({ ...active, phase: 'revealing' })
        }
      })
    })
    return ()=>{ cancelled = true; cancelAnimationFrame(first); cancelAnimationFrame(second) }
  },[handoff,error,data?.id])
  // The fade is only opacity in CSS; the timer matches it so no transparent
  // sheet is left behind. Reduced motion never reaches this phase.
  useEffect(()=>{
    if (!handoff || handoff.phase !== 'revealing') return
    const target = handoff.id
    const timer = window.setTimeout(()=>{
      if (handoffRef.current?.id !== target) return
      handoffRef.current = null
      setHandoffState(null)
      opening.current = false
    },190)
    return ()=>window.clearTimeout(timer)
  },[handoff])

  // The only path that creates a new topic from the composer. The lock is set
  // synchronously so repeated Enter, double clicks and key repeat cannot slip
  // a second document in before the Home view unmounts.
  function open(prompt: string) {
    if (opening.current) return
    opening.current = true
    const nextId = crypto.randomUUID()
    pending.current = { id: nextId, prompt }
    setHandoff({ id: nextId, title: excerptTitle(prompt, 32), phase: 'holding' })
    location.hash = nextId
  }

  const stay=()=>setDestination(undefined)
  let view: ReactNode = null
  if (!id) view = <HomeView open={open} recents={recent()} />
  else if (error) view = <p role="alert">无法打开本地文稿。<a href="#">返回首页</a></p>
  else if (data?.id === id) view = <>
    {children(data)}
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
  return <>
    {view}
    {handoff && !error && <HomeHandoff title={handoff.title} phase={handoff.phase} />}
  </>
}
