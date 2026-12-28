import {Lens,type LensInfo} from './Lens.tsx'
import { arrange, avoidOverlap, gutter, measurePaper, type Measure } from './nodeLayout.ts'
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { RouteMap, type RouteNode } from './RouteMap.tsx'
import type { Workspace } from './Topics.tsx'
import { createPortal } from 'react-dom'
import { Overlay } from './features/document/Panels.tsx'
import { draftKey, unsaved } from './features/document/workspace.ts'
import { localDocument } from './store.ts'
import { Icon } from './icons.tsx'

import type { Manuscript } from './store.ts'
import { QuotePreview } from './features/document/QuotePreview.tsx'
import { excerptTitle } from './features/document/markdown.ts'

import {Find} from './features/intelligence/Find.tsx'
import {TopicIndex} from './features/intelligence/TopicIndex.tsx'
import {PointLayer} from './features/intelligence/PointLayer.tsx'
import {PasteBridge} from './features/bridge/PasteBridge.tsx'
import {useConvergence} from './features/convergence/Converge.tsx'
import {NodeId, Surfaces, type Registry} from './features/convergence/surfaces.ts'
import type {Evidence} from './store.ts'
import { TopicContext } from './features/intelligence/client.ts'
import { registerArchiveView } from './adapters/Archive.tsx'
import { previousView,rememberView,inDsh } from './adapters/dsh.ts'

import {boxBetween,duration,easing,intersecting,motion,renderer,tween,type Point,type Position} from './canvasMotion.ts'
export type Fork = { evidence?:Evidence[]; quote:string; branch:string; turn:number; content:Manuscript; markdown:string }
type Card = Point & { id:string; order?:number; width?:number; stack?:boolean; resting?:boolean; deleted?:boolean; deletedTitle?:string; collapsed?:boolean; folds?:string[]; parent?:string; quote?:string; branch?:string; turn?:number; title?:string }
export type NodeProps = Workspace & {
  synthesis:Pick<ReturnType<typeof useConvergence>,'canCompare'|'locked'|'choices'|'task'|'picker'|'start'|'review'|'reviewing'>
  present:()=>boolean; parent?:string;origin?:string;reveal:()=>void
  citation?:ReactNode
  inspect:(info:LensInfo)=>void
  followSource:(open:()=>void)=>void
  current:boolean; child:boolean; overview:()=>void; focus:boolean; setFocus:(value:boolean)=>void
  collapsed:boolean; folds?:string[]; fold:(keys:string[],all:boolean)=>void; expand:()=>void; fork:(request:Fork,background:boolean)=>void
}
type Render = (props:NodeProps)=>ReactNode
type Camera = Point & { zoom:number }
type Gesture={
  start:Point; camera:Camera; pointer:number; side:number; initialWidth:number; card?:Card
  kind:'pan'|'box'|'resize'|'move'
  ids:string[]; origin:Map<string,Position>; moved?:boolean; delta?:Point
  targets?:ReturnType<typeof avoidOverlap>
  draw:ReturnType<typeof renderer>
}

function Child({card,request,children}:{card:Card;request?:Fork;children:(w:Workspace)=>ReactNode}) {
  const [data,setData]=useState<Workspace>()
  const [error,setError]=useState(false)
  useEffect(()=>{
    let live=true
    const doc=localDocument(request?.markdown ?? '', 'gitbrain-topic-'+card.id, request?.content ?? {
      title:card.title || '',body:{type:'doc',content:[{type:'paragraph'}]}
    },request?.evidence)
    doc.history().then(initial=>{
      if (live) setData({id:card.id,doc,initial,prompt:''})
    }).catch(()=>{if (live) setError(true)})
    return ()=>{live=false;void doc.close().catch(()=>{})}
  },[card.id,card.title,request])
  if (error) return <p role="alert">节点打开失败，请检查本地存储后重试。</p>
  return data ? children(data) : <p role="status">正在打开节点…</p>
}

// Positions use node-sized units so the layout also works on a narrower screen.
function readCards(prefix:string,id:string) {
  const root:Card={id,x:0,y:0}
  const others:Card[]=[]
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) {
      const card:Card=JSON.parse(localStorage.getItem(key)!)
      if (!card || key!==prefix+card.id || !Number.isFinite(card.x) || !Number.isFinite(card.y)) continue
      if (card.id===id) Object.assign(root,{x:card.x,y:card.y,width:card.width,collapsed:card.collapsed,folds:card.folds,deleted:card.deleted,deletedTitle:card.deletedTitle})
      else if (card.parent && /^[0-9a-f-]{36}$/.test(card.id)) others.push(card)
    }
  } catch { /* The root document remains available without layout storage. */ }
  return [root,...others.sort((a,b)=>(a.order ?? 0)-(b.order ?? 0))]
}
function dimensions() {
  const width=document.getElementById('gb-workspace')?.clientWidth || window.innerWidth
  const height=window.innerHeight-(window.innerWidth<=660?56:64)
  return {width,height,w:Math.min(inDsh?760:940,width-(width<=660?20:width>=1020?172:68)),h:Math.max(290,Math.min(940,height-88))}
}

export function Board({root,render}:{root:Workspace;render:Render}) {
  const [registry]=useState<Registry>(()=>new Map())
  return <TopicContext.Provider value={root.id}><Surfaces.Provider value={registry}>
    <Canvas root={root} render={render}/>
  </Surfaces.Provider></TopicContext.Provider>
}

function Canvas({root,render}:{root:Workspace;render:Render}) {
  const registry=useContext(Surfaces)
  const prefix='gitbrain:canvas:'+root.id+':'
  const [layout,setCards]=useState(()=>readCards(prefix,root.id))
  const synthesis=useConvergence(layout)
  const {task,locked,choices}=synthesis
  const cards=useMemo(()=>layout.filter(c=>!c.deleted),[layout])
  useLayoutEffect(()=>{
    if (inDsh) return registerArchiveView({root:root.id,registry,ids:cards.map(c=>c.id),blocked:!!task})
  },[root.id,registry,cards,task])
  const trash=layout.filter(c=>c.deleted)
  const [deleting,setDeleting]=useState<Card>()
  const [recycling,setRecycling]=useState(false)
  const [lastView]=useState(()=>previousView(root.id,cards.map(card=>card.id)))
  const [current,activate]=useState(lastView?.id ?? cards[0]?.id ?? root.id)
  const [metrics,setMetrics]=useState<Record<string,Measure>>({})
  const [focus,setFocus]=useState(false)
  const [failed,setFailed]=useState(false)
  const [size,resize]=useState(dimensions)
  const {width,height,w,h}=size
  // Preserve the coordinate units used by existing local layouts.
  const dx=w+112, dy=h+68
  function paperWidth(card:Card) {
    return card.width && Number.isFinite(card.width) ? Math.max(320,Math.min(1600,card.width)) : w
  }
  const paperHeight=(c:Card)=>metrics[c.id]?.height ?? 300
  const source=(c:Card)=>c.parent && c.branch ? metrics[c.parent]?.marks[c.branch] : undefined
  const geometry=useMemo(()=>arrange(cards.map(c=>{
    const mark=source(c)
    return {
      id:c.id,parent:c.parent,resting:c.resting,auto:!!c.parent && (c.stack ?? Number.isInteger(c.y)),
      x:c.x*dx,y:c.y*dy,width:paperWidth(c),height:paperHeight(c),
      entry:metrics[c.id]?.entry ?? 68,rank:mark?.rank ?? -1,
      source:mark?.offset ?? (c.parent && metrics[c.parent]?.entry || 68)
    }
  })),[cards,metrics,dx,dy])
  const topOf=(c:Card)=>geometry.get(c.id)?.y ?? c.y*dy
  const centerX=(c:Card)=>geometry.get(c.id)?.x ?? c.x*dx
  const stage=useRef<HTMLDivElement>(null)
  const drag=useRef<Gesture|null>(null)
  const [group,setGroup]=useState<string[]>([])
  const [marquee,setMarquee]=useState<ReturnType<typeof boxBetween>>()
  const [hover,setHover]=useState<string>()
  const [flash,setFlash]=useState<string>()
  const [hand,setHand]=useState(false)
  const [moving,setMoving]=useState<string[]>([])
  const pulse=useRef(0)
  const panAnimation=useRef<Animation|undefined>(undefined)
  const scene=useRef<HTMLDivElement>(null)
  const incoming=useRef(new Set<string>())
  const animation=useRef(0)
  const drawing=useRef(new Map<string,Position>())

  const [restored,setRestored]=useState<Workspace>()
  const requests=useRef(new Map<string,Fork>())
  function center(card:Card,zoom=1) {
    return {x:-centerX(card)*zoom,y:-topOf(card)*zoom,zoom}
  }
  const [camera,setCamera]=useState(()=>lastView?.camera ?? center(cards.find(c=>c.id===current) ?? cards[0] ?? layout[0]!))
  const [lens,setLens]=useState<(LensInfo & {camera:Camera;focus:boolean;scroll:number})>()
  function inspect(info:LensInfo) {
    if(lens){leaveLens();return}
    const scroll=stage.current?.querySelector('.paper.current main')?.scrollTop??0
    setLens({...info,camera,focus,scroll})
    setHover(undefined)
    setGroup([])
    setFocus(false)
    const participating=cards.filter(c=>c.id===info.id || info.refs.some(r=>r.node===c.id))
    frame(participating)
  }
  function leaveLens(edit=false){
    if(!lens)return
    setLens(undefined)
    setCamera(lens.camera)
    setFocus(lens.focus)
    activate(lens.id)
    requestAnimationFrame(()=>stage.current?.querySelector('.paper.current main')?.scrollTo(0,lens.scroll))
    if(edit)lens.manage()
  }

  const [back,setBack]=useState<{id:string;camera:Camera;focus:boolean;scroll:number}>()
  function followSource(open:()=>void) {
    const scroll=stage.current?.querySelector('.paper.current main')?.scrollTop??0
    setBack({id:current,camera,focus,scroll})
    open()
  }
  function returnToParagraph() {
    if (!back) return
    activate(back.id)
    setFocus(back.focus)
    setCamera(back.camera)
    requestAnimationFrame(()=>stage.current?.querySelector('.paper.current main')?.scrollTo(0,back.scroll))
    setBack(undefined)
  }
  const [route,setRoute]=useState<{nodes:RouteNode[];prior:Camera}>()
  useEffect(()=>{if(lens&&(task||choices||route))leaveLens()},[task,choices,route])
  useEffect(()=>{
    if (task || choices || focus || route) {
      setGroup(prev=>prev.length?[]:prev)
      setHover(undefined)
    }
  },[task,!!choices,focus,!!route])
  useEffect(()=>()=>clearTimeout(pulse.current),[])
  const [showIndex,setShowIndex]=useState(false)
  const routeSize=useRef({width:0,height:0})
  const fitMap=useCallback((w:number,h:number)=>{
    routeSize.current={width:w,height:h}
    const bottom=width<1020?132:94
    const z=Math.max(.01,Math.min(1,(width-(width<1020?44:184))/w,(height-bottom-24)/h))
    setCamera({x:-w*z/2,y:(height-bottom-h*z)/2-12,zoom:z})
  },[width,height])
  function openMap(){
    pendingOverview.current=false
    pendingReveal.current=undefined
    const nodes=cards.map(c=>({
      id:c.id,parent:c.parent,rank:source(c)?.rank??Number.MAX_SAFE_INTEGER,
      title:registry.get(c.id)?.read().title.trim() || c.title || '未命名文稿'
    }))
    setRoute({nodes,prior:camera})
  }
  function closeMap(id?:string){
    if(!route) return
    const card=cards.find(c=>c.id===id)
    if(card) activate(card.id)
    setCamera(card?center(card):route.prior)
    setRoute(undefined)
  }
  useEffect(()=>{
    if(!route) return
    function escape(e:KeyboardEvent){
      if(e.key==='Escape' && !e.isComposing && !document.querySelector('dialog[open]')) closeMap()
    }
    function header(e:Event){if((e.target as Element).closest('header') && !(e.target as Element).closest('.gb-sidebar-trigger')) closeMap()}
    document.addEventListener('keydown',escape)
    document.addEventListener('click',header,true)
    return ()=>{
      document.removeEventListener('keydown',escape)
      document.removeEventListener('click',header,true)
    }
  },[route])
  const {x,y,zoom}=camera
  const selected=cards.find(c=>c.id===current) ?? cards[0] ?? layout[0]!
  function store(card:Card) {
    try {localStorage.setItem(prefix+card.id,JSON.stringify(card)); return true}
    catch {setFailed(true); return false}
  }
  function remove(card:Card) {
    const el=stage.current?.querySelector<HTMLElement>('[data-id="'+card.id+'"]')
    const deletedTitle=el?.querySelector<HTMLInputElement>('input.title')?.value || card.title || '未命名文稿'
    const next={...card,deleted:true,deletedTitle}
    setDeleting(undefined)
    setGroup(list=>list.filter(id=>id!==card.id))
    if (!store(next)) return
    unsaved.delete(draftKey+(card.id==='demo'?'':':'+card.id))
    requests.current.delete(card.id)
    setCards(list=>list.map(n=>n.id===card.id?next:n))
    const other=cards.find(n=>n.id===card.parent) ?? cards.find(n=>n.id!==card.id)
    if (other) {activate(other.id);setCamera(center(other))}
  }
  async function recover(card:Card) {
    if (card.id===root.id) {
      try { setRestored({...root,initial:await root.doc.history(),prompt:''}) }
      catch { setFailed(true);return }
    }
    const next={...card,deleted:false,deletedTitle:undefined}
    if (!store(next)) return
    setCards(list=>list.map(n=>n.id===card.id?next:n))
    setRecycling(false)
    activate(card.id)
    setCamera(center(next))
  }
  function frame(group:Card[],reading=false) {
    if (!group.length) return
    const left=Math.min(...group.map(c=>centerX(c)-paperWidth(c)/2))
    const right=Math.max(...group.map(c=>centerX(c)+paperWidth(c)/2))
    const top=Math.min(...group.map(topOf)),bottom=Math.max(...group.map(c=>topOf(c)+paperHeight(c)))
    const z=Math.min(1,(width-48)/(right-left),reading ? 1 : (height-104)/(bottom-top))
    const zoom=Math.max(.01,z)
    const offset=inDsh ? Math.max(0,(height-64-(bottom-top)*zoom)*.4) : 0
    setCamera({x:-(left+right)*zoom/2,y:offset-top*zoom,zoom})
  }
  function scale(factor:number,px=0,py=0) {
    setCamera(old=>{
      const zoom=Math.min(2,Math.max(.01,old.zoom*factor))
      return {zoom,x:px+(old.x-px)*zoom/old.zoom,y:py+(old.y-py)*zoom/old.zoom}
    })
  }
  useLayoutEffect(()=>{
    const resizeBoard=()=>{
      const next=dimensions()
      resize(prev=>prev.width===next.width && prev.height===next.height?prev:next)
    }
    const observer=new ResizeObserver(resizeBoard)
    observer.observe(stage.current!)
    window.addEventListener('resize',resizeBoard)
    return ()=>{observer.disconnect();window.removeEventListener('resize',resizeBoard)}
  },[])
  useLayoutEffect(()=>{
    if (focus) return
    const papers=stage.current!.querySelectorAll<HTMLElement>('.paper')
    let frame=0
    function measure() {
      const next:Record<string,Measure>={}
      for (const el of papers) {
        if (el.offsetWidth && el.querySelector('main')) next[el.dataset.id!]=measurePaper(el)
      }
      setMetrics(old=>JSON.stringify(old)===JSON.stringify(next)?old:next)
    }
    function schedule() { if (!frame) frame=requestAnimationFrame(()=>{frame=0;measure()}) }
    const mutations=new MutationObserver(schedule)
    const sizes=new ResizeObserver(schedule)
    for (const paper of papers) {
      if (cards.length>1) mutations.observe(paper,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','data-branch','hidden']})
      sizes.observe(paper)
    }
    document.fonts.addEventListener('loadingdone',schedule)
    measure()
    return ()=>{
      cancelAnimationFrame(frame)
      sizes.disconnect()
      mutations.disconnect()
      document.fonts.removeEventListener('loadingdone',schedule)
    }
  },[cards,focus,size])
  // Interpolate the papers and both ends of every curve with one clock.
  // Keep animation frames out of React so editors never render per frame.
  useLayoutEffect(()=>{
    const board=stage.current!
    const paint=renderer(board,geometry)
    const gesture=drag.current
    if (gesture?.kind==='move' && gesture.moved) {
      gesture.draw=paint
      paint(drawing.current)
      return
    }
    const from=new Map(drawing.current)
    const animated=motion() && !focus && !drag.current
    for (const id of incoming.current) {
      const node=geometry.get(id)
      if (!node || !metrics[id]) continue
      incoming.current.delete(id)
      if (!animated) continue
      from.set(id,{...node,x:node.x-32})
      for (const el of board.querySelectorAll('[data-id="'+id+'"],[data-child="'+id+'"]'))
        el.animate([{opacity:0},{opacity:1}],{duration,easing})
    }
    const animate=animated && [...geometry.values()].some(n=>{
      const old=from.get(n.id)
      return old && (old.x!==n.x || old.y!==n.y || old.entry!==n.entry || old.source!==n.source)
    })
    const start=performance.now()
    function step(now:number) {
      const remaining=animate ? Math.max(0,1-(now-start)/duration)**3 : 0
      drawing.current=tween(from,geometry,remaining)
      paint(drawing.current)
      if (board.classList.contains('lens-active')) board.dispatchEvent(new Event('gitbrain:layout'))
      if (remaining) animation.current=requestAnimationFrame(step)
    }
    step(start)
    return ()=>cancelAnimationFrame(animation.current)
  },[geometry,focus])

  useEffect(()=>()=>cancelAnimationFrame(animation.current),[])

  const pendingOrigin=useRef<string|undefined>(undefined)
  useLayoutEffect(()=>{
    const card=cards.find(c=>c.id===pendingOrigin.current)
    if (!card || source(card)?.folded) return
    pendingOrigin.current=undefined
    locateParent(card)
  },[metrics])
  function locateParent(card:Card) {
    const parent=cards.find(c=>c.id===card.parent)
    if (!parent) return
    if (source(card)?.folded && (parent.collapsed || parent.folds?.length)) {
      pendingOrigin.current=card.id
      setFolds(parent,false)
      return
    }
    activate(parent.id)
    setHover(undefined)
    setFlash(card.id)
    clearTimeout(pulse.current)
    pulse.current=window.setTimeout(()=>setFlash(undefined),1450)
    const next={...center(parent),y:-topOf(parent)-Math.max(0,geometry.get(card.id)!.source-height*.3)}
    panAnimation.current?.cancel()
    if (motion() && scene.current) panAnimation.current=scene.current.animate([
      {transform:scene.current.style.transform},
      {transform:'translate('+next.x+'px,'+next.y+'px) scale(1)'}
    ],{duration:320,easing})
    setCamera(next)
  }
  const pendingReveal=useRef<string|undefined>(undefined)
  useLayoutEffect(()=>{
    // Wait for the branch mark measurement. A selection near the end of a
    // long document can be many screens away from the parent's top edge.
    if (!pendingReveal.current || focus) return
    const child=cards.find(c=>c.id===pendingReveal.current)
    if (!child || !metrics[child.id] || !child.parent || !metrics[child.parent]) return
    pendingReveal.current=undefined
    const parent=cards.find(c=>c.id===child.parent)
    if (parent && width>=1080 && centerX(child)>centerX(parent) && topOf(child)-topOf(parent)-geometry.get(child.id)!.source<height*.4) {
      const left=centerX(parent)-paperWidth(parent)/2
      const right=centerX(child)+paperWidth(child)/2
      const zoom=Math.min(1,(width-48)/(right-left))
      // Keep both grips accessible when there is room above the new answer.
      const fits=(topOf(child)-topOf(parent)+Math.min(240,paperHeight(child)))*zoom < height-104
      const top=fits ? topOf(parent) : Math.max(topOf(parent),topOf(child)-72)
      setCamera({x:-(left+right)*zoom/2,y:-top*zoom,zoom})
    } else setCamera(center(child))
  },[metrics,focus])
  const pendingOverview=useRef(!lastView && cards.length>1 && width>=1080)
  // Keep the reading position relative to the active node as available width changes.
  const lastLayout=useRef({size,x:centerX(selected),y:topOf(selected)})
  useLayoutEffect(()=>{
    const previous=lastLayout.current
    const x=centerX(selected),y=topOf(selected)
    if (previous.size!==size && !route) setCamera(c=>({...c,
      x:c.x+(previous.x-x)*c.zoom,y:c.y+(previous.y-y)*c.zoom}))
    lastLayout.current={size,x,y}
  })
  useEffect(()=>{if(!route)rememberView(root.id,current,camera)},[root.id,current,camera,route])
  useLayoutEffect(()=>{
    // Restored children load asynchronously. Fit once after measuring their
    // editors so a short loading placeholder cannot determine the camera.
    if (!pendingOverview.current || cards.some(c=>!metrics[c.id])) return
    pendingOverview.current=false
    frame(cards)
  },[metrics,cards])
  useLayoutEffect(()=>{window.dispatchEvent(new Event('gitbrain:camera'))},[camera,cards,focus,metrics,size])
  useEffect(()=>{
    const el=stage.current!
    let panningUntil=0
    function reveal(e:Event) {
      if (focus || route || !(e.target instanceof HTMLElement)) return
      const box=el.getBoundingClientRect()
      const {top,bottom,align}= (e as CustomEvent).detail
      const limit=box.bottom-(width<1020 && el.querySelector('.layout-controls')?122:80)
      const delta=align ? box.top+box.height*.3-top :
        bottom>limit ? limit-bottom : top<box.top+22 ? box.top+22-top : 0
      if (delta) setCamera(c=>({...c,y:c.y+delta}))
    }
    function wheel(e:WheelEvent) {
      if (focus || !(e.target instanceof Element) || e.target.closest('.tools,.synth-bar')) return
      if (drag.current) {e.preventDefault();return}
      panAnimation.current?.cancel()
      pendingOverview.current=false
      const zooming=e.ctrlKey || e.metaKey
      const paper=e.target.closest('.paper')
      // The event target may be a tiny KaTeX glyph. Only yield to the actual
      // scroll container, and only when it can consume the intended axis.
      const scroller=e.target.closest<HTMLElement>('.synth-history,.decision-edit,textarea:focus,pre,.math-block,.tableWrapper')
      if (!zooming && scroller) {
        const horizontal=e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY)
        const delta=horizontal ? e.deltaX || e.deltaY : e.deltaY
        const at=horizontal ? scroller.scrollLeft : scroller.scrollTop
        const max=horizontal ? scroller.scrollWidth-scroller.clientWidth : scroller.scrollHeight-scroller.clientHeight
        if ((horizontal || !scroller.matches('.math-block')) && max>1 &&
            (delta<0 ? at>0 : delta>0 && at<max-1)) return
      }
      // WheelEvent has no device ID. Keep continuous pixel gestures together
      // even if a later event happens to equal a mouse wheel detent.
      const now=performance.now()
      const detent=e.deltaMode!==0 || (!e.deltaX && now>panningUntil &&
        [100,120,150,200,240,300,360].includes(Math.abs(e.deltaY)))
      e.preventDefault()
      if (!zooming && (!detent || paper || e.altKey)) {
        panningUntil=now+180
        const unit=e.deltaMode===1 ? 18 : e.deltaMode===2 ? height*.85 : 1
        setCamera(c=>({...c,x:c.x-e.deltaX*unit,y:c.y-e.deltaY*unit}))
        return
      }
      const rect=el.getBoundingClientRect()
      scale(Math.exp(-e.deltaY*.002),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-24)
    }
    el.addEventListener('gitbrain:reveal',reveal)
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>{
      el.removeEventListener('wheel',wheel)
      el.removeEventListener('gitbrain:reveal',reveal)
    }
  },[focus,height,width,route])

  function fork(parent:Card,request:Fork,background:boolean) {
    const card:Card={id:crypto.randomUUID(),order:layout.length,parent:parent.id,stack:true,x:(centerX(parent)+paperWidth(parent)/2+w/2+gutter)/dx,y:topOf(parent)/dy,
      quote:excerptTitle(request.quote,180),branch:request.branch,turn:request.turn,title:request.content.title}
    if (!store(card) && request.evidence) throw Error('无法保存新节点，请检查本地空间。')
    incoming.current.add(card.id)
    requests.current.set(card.id,request)
    setCards(list=>[...list,card])
    if (background) return
    setRoute(undefined)
    pendingReveal.current=request.branch ? card.id : undefined
    activate(card.id)
    setFocus(false)
    if (width>=1080 && Math.abs(card.y*dy-topOf(parent))<1) frame([parent,card],true)
    else setCamera(center(card))
  }
  const compareHint='按住 Ctrl / ⌘ 点击节点可选择或取消选择，选中多个节点后并排阅读'
  const multi=!lens && cards.length>1 && !route && !focus && !task && !choices
  function start(e:PointerEvent,card?:Card,side=0) {
    if (focus || (e.button!==0 && e.button!==1) || drag.current) return
    const pan=hand || e.button===1
    const kind=pan?'pan':side?'resize':card?'move':
      multi && e.pointerType!=='touch'?'box':'pan'
    e.preventDefault()
    if (kind!=='resize') stage.current?.focus({preventScroll:true})
    e.currentTarget.setPointerCapture(e.pointerId)
    const ids=card ? (group.includes(card.id)?group:[card.id]) : (e.shiftKey || e.ctrlKey || e.metaKey)?group:[]
    if (kind==='move') {
      setHover(undefined)
      if (card && !group.includes(card.id) && group.length) setGroup([])
    }
    const at=card && drawing.current.get(card.id)
    const initial=card && at && (!card.stack || card.resting) ? {...card,x:at.x/dx,y:at.y/dy} : card
    drag.current={kind,ids,origin:new Map(drawing.current),draw:renderer(stage.current!,geometry),
      side,initialWidth:card?paperWidth(card):0,start:{x:e.clientX,y:e.clientY},card:initial,camera,pointer:e.pointerId}
  }
  function move(e:PointerEvent) {
    const d=drag.current
    if (!d) {
      if (focus || route || lens || e.buttons || e.pointerType==='touch' || task || choices) return
      const el=e.target as Element
      const paper=el.closest<HTMLElement>('.paper')
      const mark=el.closest('.math-view')?.nextElementSibling ?? el.closest('[data-branch]')
      const branch=mark?.getAttribute('data-branch')
      const node=branch && cards.find(c=>c.parent===paper?.dataset.id && c.branch===branch)
      const id=node?node.id:paper?.classList.contains('child')?paper.dataset.id:undefined
      if (id!==hover) setHover(id)
      return
    }
    if (d.pointer!==e.pointerId) return
    const mx=e.clientX-d.start.x,my=e.clientY-d.start.y
    if (!d.moved && Math.hypot(mx,my)<3) return
    const first=!d.moved
    d.moved=true
    const card=d.card
    if (d.kind==='pan') {
      setCamera({...d.camera,x:d.camera.x+mx,y:d.camera.y+my})
    } else if (d.kind==='box') {
      const board=stage.current!,r=board.getBoundingClientRect()
      const to={x:e.clientX,y:e.clientY},box=boxBetween(d.start,to)
      setMarquee({...box,left:box.left-r.left,top:box.top-r.top})
      const ids=[...new Set([...d.ids,...intersecting(board,d.start,to)])]
      setGroup(prev=>prev.length===ids.length && prev.every((id,i)=>ids[i]===id)?prev:ids)
    } else if (card && d.kind==='resize') {
      const width=Math.max(320,Math.min(1600,Math.round(d.initialWidth+d.side*mx/d.camera.zoom)))
      const x=card.x+d.side*(width-d.initialWidth)/(2*dx)
      setCards(list=>list.map(n=>n.id===card.id ? {...card,width,x} : n))
    } else if (card) {
      if (first) {
        cancelAnimationFrame(animation.current)
        setMoving(d.ids)
      }
      const delta={x:mx/d.camera.zoom,y:my/d.camera.zoom}
      d.delta=delta
      const nodes=cards.map(c=>{
        const n=geometry.get(c.id)!
        const pos=n.auto && n.resting && !d.ids.includes(c.id)
          ? {x:c.x*dx,y:c.y*dy} : d.origin.get(c.id)
        return pos ? {...n,x:pos.x,y:pos.y} : n
      })
      // V4 computes the layout on pointermove. A separate easing loop here
      // makes neighbours chase the pointer and overshoot when it reverses.
      d.targets=avoidOverlap(nodes,d.ids,delta)
      drawing.current=d.targets
      d.draw(drawing.current)
    }
  }
  function end(e:PointerEvent) {
    const d=drag.current
    if (!d || d.pointer!==e.pointerId) return
    if (e.type==='pointerup' && d.kind==='move' && d.moved) move(e)
    drag.current=null
    const cancelled=e.type==='pointercancel' || e.type==='lostpointercapture'
    if (d.kind==='move' && d.moved) {
      cancelAnimationFrame(animation.current)
      setMoving([])
      if (cancelled || !d.delta || (!d.delta.x && !d.delta.y)) {
        drawing.current=new Map(geometry)
        d.draw(drawing.current)
        return
      }
      const next=layout.map(card=>{
        const at=d.targets?.get(card.id)
        if (!at || card.deleted) return card
        const moved=d.ids.includes(card.id)
        const was=geometry.get(card.id)!
        if (!moved && (!was.auto || was.resting)) return card
        // Keep automatic baselines so a later drag can uncover the original slot.
        const pos=moved ? at : d.origin.get(card.id) ?? was
        const placed={...card,x:pos.x/dx,y:pos.y/dy,stack:!moved,resting:!moved}
        return store(placed)?placed:card
      })
      setCards(next)
    } else if (d.kind==='box') {
      setMarquee(undefined)
      if (!d.moved || cancelled) setGroup(d.ids)
    } else if (d.kind==='resize' && d.card) {
      store(cards.find(c=>c.id===d.card!.id)!)
    } else if (d.kind==='pan' && !d.moved && !hand) setGroup([])
  }
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if (e.isComposing || document.querySelector('dialog[open],.assist,.parallel-reading')) return
      if (e.key==='Escape' && group.length && !drag.current) setGroup([])
      if (e.code!=='Space' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || focus) return
      if (e.target instanceof Element && e.target.closest('button,input,textarea,select,[contenteditable=true]')) return
      e.preventDefault()
      setHand(true)
    }
    function release(e:KeyboardEvent) {if (e.code==='Space') setHand(false)}
    function blur(){setHand(false)}
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',release)
    window.addEventListener('blur',blur)
    return ()=>{
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',release)
      window.removeEventListener('blur',blur)
    }
  },[focus,group.length])
  function setFolds(card:Card,collapsed:boolean,folds?:string[]) {
    const next={...card,collapsed,folds}
    store(next)
    setCards(list=>list.map(n=>n.id===card.id ? next : n))
  }
  function resetWidth(card:Card) {
    const next={...card,width:undefined}
    store(next)
    setCards(list=>list.map(n=>n.id===card.id ? next : n))
  }
  function resetLayout() {
    const next=layout.map(c=>{
      const placed=geometry.get(c.id)
      return c.parent && placed && (!placed.auto || c.resting) ? {...c,stack:true,resting:false} : c
    })
    setCards(next.map((c,i)=>c===layout[i] || store(c) ? c : layout[i]!))
    pendingOverview.current=true
  }
  const highlighted=flash ?? hover ?? (selected.parent ? selected.id : undefined)
  const groupNodes=group.flatMap(id=>geometry.get(id)??[])
  const groupLeft=Math.min(...groupNodes.map(n=>n.x-n.width/2))
  const groupRight=Math.max(...groupNodes.map(n=>n.x+n.width/2))
  const groupTop=24+y+zoom*Math.min(...groupNodes.map(n=>n.y))
  const groupBottom=24+y+zoom*Math.max(...groupNodes.map(n=>n.y+n.height))
  const toolbarY=groupTop>=68 ? groupTop-60 : groupBottom<height-116 ? groupBottom+10 : 10
  const toolbarX=width/2+x+zoom*(groupLeft+groupRight)/2
  const activeEdges=cards.filter(c=>c.parent && c.branch && source(c))
  // Target Tiptap decorations without touching editable DOM or the saved mark colour.
  const markRules=activeEdges.map(c=>{
    const branch='[data-branch="'+CSS.escape(c.branch!)+'"]'
    const match='.board:not(.solo) .paper[data-id="'+CSS.escape(c.parent!)+'"] .prose '
    const active=hover===c.id||flash===c.id
    const rule=active?'--linked-ink:var(--linked-active-ink,#224fc6);--linked-bg:var(--linked-active-bg,#dce6ff);--linked-decoration:none;':
      '--linked-default:var(--linked-resting-bg,#fff3b5);'
    return match+':is(.branch-mark'+branch+',.math-view:has(+ '+branch+')){'+rule+'}'
  }).join('\n')
  return <div ref={stage} tabIndex={-1} className={'board'+(focus?' solo':'')+(hand?' panning':'')+(multi?' selectable':'')} aria-label="话题画布"
      onPointerDownCapture={e=>{
        if(lens && !(e.target as Element).closest('.lens-tools,.source-badge')){e.preventDefault();e.stopPropagation();leaveLens();return}
        pendingOverview.current=false
        pendingOrigin.current=undefined
        panAnimation.current?.cancel()
        clearTimeout(pulse.current)
        setFlash(undefined)
        if ((hand || e.button===1) && !focus && !(e.target as Element).closest('button,.synth-bar,.group-tools,dialog')) {
          e.stopPropagation()
          start(e)
        }
      }}
      onPointerLeave={()=>setHover(undefined)}
      onPointerDown={e=>{if (e.target===e.currentTarget || (route && !(e.target as Element).closest('button'))) start(e)}} onPointerMove={move}
      onLostPointerCapture={end} onPointerUp={end} onPointerCancel={end}>
    <style>{markRules}</style>
    {lens&&<Lens info={lens} exit={leaveLens}/>}
    {marquee && <div className="node-marquee" style={marquee}/>}
    {multi && groupNodes.length>0 && !marquee && !moving.length &&
      <div role="toolbar" aria-label="多选工具栏" className="group-tools"
        style={{top:toolbarY,left:width<500?width/2:Math.max(191,Math.min(width-245,toolbarX))}}>
        <strong>已选 {group.length} 项</strong>
        {group.length>=2 && <button title={compareHint} onClick={()=>synthesis.compare(group)}><Icon name="compare" size={16}/>并排阅读</button>}
        <button onClick={()=>synthesis.pickGroup(group)}><Icon name="converge" size={16}/>收束</button>
        <button onClick={()=>void synthesis.start({intent:{kind:'selection',ids:group},manual:true,decisions:true})}>
          <Icon name="pen" size={16}/>记录判断</button>
        <button aria-label="取消多选" onClick={()=>setGroup([])}><Icon name="close" size={16}/></button>
      </div>}
    {route && <div className="scene" style={{transform:'translate('+x+'px,'+y+'px) scale('+zoom+')'}}>
      <RouteMap nodes={route.nodes} selected={current} open={closeMap} fit={fitMap}/>
    </div>}
    <div ref={scene} className="scene" inert={!!route} style={{transform:'translate('+x+'px,'+y+'px) scale('+zoom+')'}}>
      <svg className="links" aria-hidden="true">
        {cards.map(c=>{
          if (!c.parent || !geometry.has(c.parent)) return null
          return <g key={c.id} data-child={c.id} data-active={highlighted===c.id} data-fallback={!source(c)}>
            <path/><circle r="5"/><circle r="6"/>
          </g>
        })}
      </svg>
      {cards.map((card,index)=>{
        const active=current===card.id, paper=paperWidth(card)
        const participating=locked.has(card.id)
        const hasParent=card.parent && cards.some(n=>n.id===card.parent)
        const hasChildren=cards.some(n=>n.parent===card.id)
        const picked=choices?.includes(card.id)
        const show=(workspace:Workspace)=><NodeId.Provider value={card.id}>{render({...workspace,synthesis,
          present:()=>!JSON.parse(localStorage.getItem(prefix+card.id) || '{}').deleted,
          inspect,citation:hasParent && card.branch && card.quote ? <button className="node-citation" title="定位父节点"
            onClick={()=>locateParent(card)}><Icon name="quote" size={15}/><span><QuotePreview text={card.quote}/></span></button> : undefined,
          parent:card.parent,origin:card.branch,reveal:()=>{activate(card.id);setFocus(false);setCamera(center(card))},child:!!card.parent,current:active,focus:focus && active,
          setFocus,followSource,overview:()=>frame(cards),collapsed:!!card.collapsed,folds:card.folds,fold:(keys,all)=>setFolds(card,all,keys),expand:()=>{if(card.collapsed || card.folds?.length) setFolds(card,false)},fork:(request,background)=>fork(card,request,background)})}</NodeId.Provider>
        const top=topOf(card)
        return <section className={'paper '+(card.parent?'child':'root')+(active?' current':'')+(card.collapsed?' collapsed':'')} key={card.id} data-id={card.id}
          data-linked={highlighted===card.id || undefined} data-moving={moving.includes(card.id) || undefined}
          data-grouped={group.includes(card.id) || undefined}
          data-picked={!!choices?!!picked:undefined} data-synth={participating?(task?.review?'review':'pending'):undefined}
          aria-busy={participating && !task?.review}
          aria-label={card.parent?'子节点 '+index:'母节点'}
          style={{left:centerX(card)-paper/2,top,width:paper}}
          onPointerDownCapture={e=>{
            const el=e.target as Element
            if (e.button===0 && !task && !el.closest('button,.resize-edge')) {
              if (choices) {
                e.preventDefault()
                e.stopPropagation()
                synthesis.toggle(card.id)
                return
              }
              if (multi && (e.ctrlKey || e.metaKey || e.shiftKey)) {
                e.preventDefault()
                e.stopPropagation()
                if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
                setGroup(prev=>prev.includes(card.id)?prev.filter(id=>id!==card.id):[...prev,card.id])
                return
              }
              if (multi && group.includes(card.id)) {
                e.stopPropagation()
                start(e,card)
                return
              }
            }
            if (group.length) setGroup([])
            if (e.button===0) {
              const mark=el.closest<HTMLElement>('[data-branch]')
              const branch=mark && cards.find(n=>n.parent===card.id && n.branch===mark.dataset.branch)
              setHover(branch?.id)
            }
            activate(card.id)
          }} onFocusCapture={()=>activate(card.id)}>
          <div className="grip" onPointerDown={e=>{if (!(e.target as Element).closest('button')) start(e,card)}}>
            {choices && <button className="pick-node" aria-label="选择节点" aria-pressed={!!picked}
              onClick={()=>synthesis.toggle(card.id)}>{picked && <Icon name="check" size={15}/>}</button>}
            <span className="handle" title="拖动移动节点 · Ctrl / ⌘ 点击选择或取消选择" aria-hidden="true"/>
            {!choices && !task && hasChildren && <button className="synth-action" title="将全部下级节点整合到本节点，保留下级节点"
              onClick={()=>void synthesis.start({intent:{kind:'absorb',id:card.id}})}><Icon name="converge" size={15}/>吸纳</button>}
            {!choices && !task && hasParent && <button className="synth-action" title="将本节点整合到上一级，保留本节点"
              onClick={()=>void synthesis.start({intent:{kind:'merge',id:card.id}})}><Icon name="undo" size={15}/>归并</button>}
            {participating && <span className="synth-label">{task?.review?'待审阅':'整理中'}</span>}
            {!card.collapsed && hasParent && (!card.branch || !card.quote) &&
              <button title="定位父节点" onClick={()=>locateParent(card)}>↖ 上一级</button>}
            <button className="center-node" title="居中阅读" onClick={()=>setCamera(center(card))}><Icon name="center" size={15}/></button>
            <button className="collapse" disabled={synthesis.reviewing && task?.plan.current===card.id} aria-expanded={!card.collapsed} title={card.collapsed?'展开节点':'收起节点'}
              onClick={()=>setFolds(card,!card.collapsed)}><Icon name="down" size={17}/></button>
            <button className="delete-node" disabled={participating} title="删除节点" onClick={()=>setDeleting(card)}><Icon name="trash" size={16}/></button>
          </div>
          {card.parent ? <Child card={card} request={requests.current.get(card.id)}>{show}</Child> : show(restored ?? root)}
          {!focus && [-1,1].map(side=><div key={side} role="separator" aria-orientation="vertical"
            aria-label={side<0?'左侧调整宽度':'右侧调整宽度'} title="拖动调整宽度，双击恢复默认宽度"
            aria-valuenow={paper} aria-valuemin={Math.min(320,w)} aria-valuemax={1600}
            className={'resize-edge '+(side<0?'left':'right')}
            onPointerDown={e=>start(e,card,side)} onDoubleClick={()=>resetWidth(card)}/>)}
        </section>
      })}
    </div>
    {!cards.length && <div className="empty-board">
      <h2>画布已清空</h2>
      <div className="line"><a href="#">返回首页</a>
        <button className="primary" onClick={()=>setRecycling(true)}>恢复节点</button></div>
    </div>}
    {deleting && createPortal(<Overlay name="删除节点？" close={()=>setDeleting(undefined)}>
      <p>只删除当前节点，保留其他节点及原文问答。以后可从画布的「已删除节点」恢复。</p>
      <div className="line bottom"><button onClick={()=>setDeleting(undefined)}>取消</button>
        <button className="primary" onClick={()=>remove(deleting)}>确认删除</button></div>
    </Overlay>,document.body)}
    {recycling && createPortal(<Overlay name="已删除节点" close={()=>setRecycling(false)}>
      {trash.map(card=><div className="line removed-node" key={card.id}>
        <span><QuotePreview text={card.deletedTitle || '未命名文稿'}/></span>
        <button onClick={()=>recover(card)}><Icon name="undo"/>恢复</button>
      </div>)}
    </Overlay>,document.body)}
    {!focus && cards.length>1 && !task && !choices && !group.length && <div className="layout-controls">
      {!route && <button title={compareHint} onClick={()=>{
        if (cards.length>2) frame(cards)
        synthesis.compare(cards.length===2?cards.map(c=>c.id):[selected.id])
      }}><Icon name="compare" size={16}/>比较</button>}
      {!route && <button title="恢复分支自动排布，保留节点宽度" onClick={resetLayout}><Icon name="board" size={16}/>自动排布</button>}
      <button aria-pressed={!!route} title={route?'退出探索路线图（Esc）':'浏览探索路线图'}
        onClick={()=>route?closeMap():openMap()}><Icon name="branch" size={16}/>{route?'返回正文':'标题概览'}</button>
    </div>}
    {!focus && cards.length>0 && <div className="tools line" aria-label="画布工具" title="空白处拖动框选 · Ctrl / ⌘ 点击选择或取消选择 · 空格拖动或双指平移 · 捏合缩放">
      <button aria-label="缩小" onClick={()=>scale(1/1.2)}>−</button>
      <button title={route?'恢复路线图比例':'居中当前节点并恢复比例'} onClick={()=>route?scale(1/zoom,0,height/2-24):setCamera(center(selected))}>{Math.round(zoom*100)}%</button>
      <button aria-label="放大" onClick={()=>scale(1.2)}><Icon name="plus" size={16}/></button>
      <i/>
      {!route && trash.length>0 && <button title="已删除节点" onClick={()=>setRecycling(true)}><Icon name="trash"/>{trash.length}</button>}
      {!route && <Find/>}
      {!route && <button aria-label="话题索引" title="话题索引" onClick={()=>setShowIndex(true)}><Icon name="links" size={17}/></button>}
      <button title="适应全部节点" onClick={()=>route?fitMap(routeSize.current.width,routeSize.current.height):frame(cards)}><Icon name="board" size={16}/>全览</button>
    </div>}
    {showIndex && <TopicIndex initial={root.id} close={()=>setShowIndex(false)}/>}
    <PointLayer hidden={!!route || !!task || !!choices} exitMap={()=>setRoute(undefined)}/>
    {!route && (cards.length ? !locked.has(selected.id) : inDsh) && <PasteBridge topic={root.id}
      snapshot={()=>[...registry.values()].flatMap(n=>n.fragments())}
      create={cards.length?item=>fork(selected,{...item,quote:item.content.title,branch:'',turn:0},false):undefined}/>}
    {failed && <div className="toast" role="alert">画布位置未能保存，请先导出重要节点。</div>}
    {back && !route && !choices && !task && cards.some(card=>card.id===back.id) &&
      <div className="synth-bar source-back">
        <button onClick={returnToParagraph}><Icon name="undo"/>返回原段</button>
        <button aria-label="关闭返回提示" onClick={()=>setBack(undefined)}><Icon name="close" size={15}/></button>
      </div>}
    {synthesis.controls}
  </div>
}
