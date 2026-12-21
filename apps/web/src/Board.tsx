import { useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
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
import {PasteBridge} from './features/bridge/PasteBridge.tsx'
import {useConvergence,type ReviewData} from './features/convergence/Converge.tsx'
import {NodeId, Surfaces, type Registry} from './features/convergence/surfaces.ts'
import type {Evidence} from './store.ts'
import { TopicContext } from './features/intelligence/client.ts'
import { previousView,rememberView,inDsh } from './adapters/dsh.ts'

type Point = { x:number; y:number }
export type Fork = { evidence?:Evidence[]; quote:string; branch:string; turn:number; content:Manuscript; markdown:string }
type Card = Point & { id:string; order?:number; width?:number; stack?:boolean; deleted?:boolean; deletedTitle?:string; collapsed?:boolean; folds?:string[]; parent?:string; quote?:string; branch?:string; turn?:number; title?:string }
export type NodeProps = Workspace & {
  synthesis:Pick<ReturnType<typeof useConvergence>,'locked'|'choices'|'task'|'picker'|'start'|'review'|'reviewing'>
  present:()=>boolean; parent?:string;origin?:string;reveal:()=>void
  current:boolean; child:boolean; overview:()=>void; focus:boolean; setFocus:(value:boolean)=>void
  collapsed:boolean; folds?:string[]; fold:(keys:string[],all:boolean)=>void; expand:()=>void; fork:(request:Fork,background:boolean)=>void
}
type Render = (props:NodeProps)=>ReactNode
type Camera = Point & { zoom:number }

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
  const width=window.innerWidth, height=window.innerHeight-(width<=660?56:64)
  // Leave room for a readable pair of documents beside the dsh sidebar.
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
  const synthesis=useConvergence(layout,commit)
  const {task,locked,choices}=synthesis
  const cards=layout.filter(c=>!c.deleted)
  const trash=layout.filter(c=>c.deleted)
  const [deleting,setDeleting]=useState<Card>()
  const [recycling,setRecycling]=useState(false)
  const [lastView]=useState(()=>previousView(root.id,cards.map(card=>card.id)))
  const [current,activate]=useState(lastView?.id ?? cards[0]?.id ?? root.id)
  const [anchors,setAnchors]=useState<Record<string,number>>({})
  const [focus,setFocus]=useState(false)
  const [failed,setFailed]=useState(false)
  const [size,resize]=useState(dimensions)
  const {width,height,w,h}=size
  const dx=w+112, dy=h+68
  function paperWidth(card:Card) {
    return card.width && Number.isFinite(card.width) ? Math.max(320,Math.min(1600,card.width)) : w
  }
  // Use the actual unscaled height, including wrapped text, formulas and the
  // composer. A node's top stays fixed as the answer grows below it.
  const [heights,setHeights]=useState<Record<string,number>>({})
  const paperHeight=(c:Card)=>heights[c.id] ?? 300
  const tops=new Map<string,number>()
  const topOf=(c:Card)=>tops.get(c.id) ?? c.y*dy
  for (const [i,c] of cards.entries()) {
    let top=c.y*dy
    if ((c.stack ?? Number.isInteger(c.y)) && c.parent) {
      const parentTop=tops.get(c.parent)
      if (parentTop!==undefined) top=parentTop+Math.max(0,(anchors[c.id] ?? 0)-90)
      for (let j=0;j<i;j++) {
        const other=cards[j]!
        if (Math.abs(other.x-c.x)*dx < (paperWidth(c)+paperWidth(other))/2+12)
          top=Math.max(top,topOf(other)+paperHeight(other)+58)
      }
    }
    tops.set(c.id,top)
  }
  const stage=useRef<HTMLDivElement>(null)
  const drag=useRef<{start:Point;card?:Card;side:number;initialWidth:number;camera:Camera;pointer:number}|null>(null)
  const [restored,setRestored]=useState<Workspace>()
  const requests=useRef(new Map<string,Fork>())
  function center(card:Card,zoom=1) {
    return {x:-card.x*dx*zoom,y:-topOf(card)*zoom,zoom}
  }
  const [camera,setCamera]=useState(()=>center(cards[0] ?? layout[0]!))
  const {x,y,zoom}=camera
  const selected=cards.find(c=>c.id===current) ?? cards[0] ?? layout[0]!
  function store(card:Card) {
    try {localStorage.setItem(prefix+card.id,JSON.stringify(card)); return true}
    catch {setFailed(true); return false}
  }
  // Stage the layout in the same synchronous turn as the confirmed write.
  // A quota error or failed document transaction must leave sources visible.
  function commit({plan,remove,nodes}:ReviewData,write:()=>void) {
    if (!remove.length) {write();return}
    const removed=new Set(remove)
    const changes=new Map<string,Card>()
    for (const card of layout) {
      if (removed.has(card.id)) {
        const deletedTitle=nodes.find(n=>n.id===card.id)?.title||'未命名文稿'
        changes.set(card.id,{...card,deleted:true,deletedTitle})
      } else if (card.parent && removed.has(card.parent) && !card.deleted) {
        // Merging an intermediate node leaves its own children on the canvas.
        // Their old quote coordinates have no meaning in the new parent.
        changes.set(card.id,{...card,parent:plan.current,branch:undefined,quote:undefined,turn:undefined})
      }
    }
    const prior=new Map<string,string>()
    try {
      for (const [id,next] of changes) {
        const key=prefix+id
        const raw=localStorage.getItem(key)
        if (!raw || JSON.parse(raw).deleted) throw Error('节点已变化，请重新核对。')
        localStorage.setItem(key,JSON.stringify(next))
        prior.set(key,raw)
      }
      write()
    } catch(error) {
      for (const [key,raw] of prior) localStorage.setItem(key,raw)
      if (error instanceof DOMException) throw Error('本地存储空间不足，未删除节点。')
      throw error
    }
    for (const id of removed) {
      unsaved.delete(draftKey+':'+id)
      requests.current.delete(id)
    }
    setCards(list=>list.map(card=>changes.get(card.id)??card))
  }
  function remove(card:Card) {
    const el=stage.current?.querySelector<HTMLElement>('[data-id="'+card.id+'"]')
    const deletedTitle=el?.querySelector<HTMLInputElement>('input.title')?.value || card.title || '未命名文稿'
    const next={...card,deleted:true,deletedTitle}
    setDeleting(undefined)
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
    const left=Math.min(...group.map(c=>c.x*dx-paperWidth(c)/2))
    const right=Math.max(...group.map(c=>c.x*dx+paperWidth(c)/2))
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
  useEffect(()=>{
    const resizeBoard=()=>resize(dimensions())
    window.addEventListener('resize',resizeBoard)
    return ()=>window.removeEventListener('resize',resizeBoard)
  },[])
  useLayoutEffect(()=>{
    if (focus) return
    const resize=new ResizeObserver(entries=>{
      setHeights(previous=>{
        const next={...previous}
        let changed=false
        for (const {target} of entries) {
          const el=target as HTMLElement
          const id=el.dataset.id!
          if (el.querySelector('main') && el.offsetHeight && next[id]!==el.offsetHeight) {
            next[id]=el.offsetHeight
            changed=true
          }
        }
        return changed ? next : previous
      })
    })
    stage.current!.querySelectorAll('.paper').forEach(p=>resize.observe(p))
    return ()=>resize.disconnect()
  },[cards.length,focus])
  // Inline marks can wrap. Use the first visible line, and the formula widget
  // for hidden TeX. When folded, attach to the heading of that section.
  useLayoutEffect(()=>{
    if (focus || !cards.some(c=>c.branch)) return
    const board=stage.current!
    let frame=0
    function measure() {
      const next:Record<string,number>={}
      for (const c of cards) {
        if (!c.parent || !c.branch) continue
        const paper=board.querySelector<HTMLElement>('[data-id="'+CSS.escape(c.parent)+'"]')
        const mark=paper?.querySelector<HTMLElement>('[data-branch="'+CSS.escape(c.branch)+'"]')
        if (!paper || !mark) continue
        let line=mark.getClientRects()[0]
        const widget=mark.previousElementSibling
        if (!line && widget?.matches('.math-view')) line=widget.getClientRects()[0]
        if (!line) {
          let block=mark.closest('.prose > *')
          while (block && !block.matches('h1,h2,h3,h4,h5,h6')) block=block.previousElementSibling
          line=(block ?? paper.querySelector('.title-wrap'))?.getClientRects()[0]
        }
        if (!line) continue
        const rect=paper.getBoundingClientRect()
        next[c.id]=Math.round((line.top+line.height/2-rect.top)*paper.offsetWidth/rect.width)
      }
      setAnchors(old=>JSON.stringify(old)===JSON.stringify(next)?old:next)
    }
    function schedule() { cancelAnimationFrame(frame); frame=requestAnimationFrame(measure) }
    const mutations=new MutationObserver(schedule)
    const sizes=new ResizeObserver(schedule)
    for (const paper of board.querySelectorAll('.paper')) {
      mutations.observe(paper,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','data-branch','hidden']})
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
  },[layout,focus,size])
  const pendingReveal=useRef<string|undefined>(undefined)
  useLayoutEffect(()=>{
    // Wait for the branch mark measurement. A selection near the end of a
    // long document can be many screens away from the parent's top edge.
    if (!pendingReveal.current || focus) return
    const child=cards.find(c=>c.id===pendingReveal.current)
    if (!child || anchors[child.id]===undefined) return
    pendingReveal.current=undefined
    const parent=cards.find(c=>c.id===child.parent)
    if (parent && width>=1080 && topOf(child)-topOf(parent)-anchors[child.id]!<height*.4) {
      const left=parent.x*dx-paperWidth(parent)/2
      const right=child.x*dx+paperWidth(child)/2
      const zoom=Math.min(1,(width-48)/(right-left))
      if(inDsh && (topOf(child)-topOf(parent)+90)*zoom<height*.7){
        frame([parent,child],true)
        return
      }
      setCamera({x:-(left+right)*zoom/2,y:-Math.max(topOf(parent),topOf(child)-72)*zoom,zoom})
    } else setCamera(center(child))
  },[anchors,focus])
  const pendingOverview=useRef(!lastView && cards.length>1 && width>=1080)
  const restoredCamera=useRef(lastView?.camera)
  useLayoutEffect(()=>{
    setCamera(restoredCamera.current??center(selected))
    restoredCamera.current=undefined
  },[size])
  useEffect(()=>{rememberView(root.id,current,camera)},[root.id,current,camera])
  useLayoutEffect(()=>{
    // Restored children load asynchronously. Fit once after measuring their
    // editors so a short loading placeholder cannot determine the camera.
    if (!pendingOverview.current || cards.some(c=>!heights[c.id])) return
    pendingOverview.current=false
    frame(cards)
  },[heights])
  useLayoutEffect(()=>{window.dispatchEvent(new Event('gitbrain:camera'))},[camera,cards,focus,heights])
  useEffect(()=>{
    const el=stage.current!
    let panningUntil=0
    function reveal(e:Event) {
      if (focus || !(e.target instanceof HTMLElement)) return
      const box=el.getBoundingClientRect()
      const {top,bottom,align}= (e as CustomEvent).detail
      const limit=box.bottom-80
      const delta=align ? box.top+box.height*.3-top :
        bottom>limit ? limit-bottom : top<box.top+22 ? box.top+22-top : 0
      if (delta) setCamera(c=>({...c,y:c.y+delta}))
    }
    function wheel(e:WheelEvent) {
      if (focus || !(e.target instanceof Element) || e.target.closest('.tools,.synth-bar')) return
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
      scale(Math.exp(-e.deltaY*.002),e.clientX-width/2,e.clientY-rect.top-24)
    }
    el.addEventListener('gitbrain:reveal',reveal)
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>{
      el.removeEventListener('wheel',wheel)
      el.removeEventListener('gitbrain:reveal',reveal)
    }
  },[focus,height,width])

  function fork(parent:Card,request:Fork,background:boolean) {
    const card:Card={id:crypto.randomUUID(),order:layout.length,parent:parent.id,stack:true,x:parent.x+(paperWidth(parent)/2+w/2+112)/dx,y:topOf(parent)/dy,
      quote:excerptTitle(request.quote,180),branch:request.branch,turn:request.turn,title:request.content.title}
    for (const n of cards) {
      if (Math.abs(n.x-card.x)*dx<(paperWidth(n)+w)/2+12)
        card.y=Math.max(card.y,(topOf(n)+paperHeight(n)+58)/dy)
    }
    if (!store(card) && request.evidence) throw Error('无法保存新节点，请检查本地空间。')
    requests.current.set(card.id,request)
    setCards(list=>[...list,card])
    if (background) return
    pendingReveal.current=request.branch?card.id:undefined
    activate(card.id)
    setFocus(false)
    if (width>=1080 && Math.abs(card.y*dy-topOf(parent))<1) frame([parent,card],true)
    else setCamera(center(card))
  }
  function start(e:PointerEvent,card?:Card,side=0) {
    if (focus || e.button!==0 || drag.current) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const initial=card && !side ? {...card,y:topOf(card)/dy,stack:false} : card
    drag.current={side,initialWidth:card?paperWidth(card):0,start:{x:e.clientX,y:e.clientY},card:initial,camera,pointer:e.pointerId}
  }
  function move(e:PointerEvent) {
    const d=drag.current
    if (!d || d.pointer!==e.pointerId) return
    const mx=e.clientX-d.start.x,my=e.clientY-d.start.y
    const card=d.card
    if (card && d.side) {
      if (!mx && !my) return
      const width=Math.max(320,Math.min(1600,Math.round(d.initialWidth+d.side*mx/d.camera.zoom)))
      const x=card.x+d.side*(width-d.initialWidth)/(2*dx)
      setCards(list=>list.map(n=>n.id===card.id ? {...card,width,x} : n))
    }
    else if (card) setCards(list=>list.map(n=>n.id===card.id ?
      {...card,x:card.x+mx/(zoom*dx),y:card.y+my/(zoom*dy)} : n))
    else setCamera({...d.camera,x:d.camera.x+mx,y:d.camera.y+my})
  }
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
  function end(e:PointerEvent) {
    if (drag.current?.pointer!==e.pointerId) return
    const card=drag.current.card
    if (card) store(cards.find(c=>c.id===card.id)!)
    drag.current=null
  }
  return <div ref={stage} className={'board'+(focus?' solo':'')} aria-label="话题画布"
      onPointerDownCapture={()=>{pendingOverview.current=false}}
      onPointerDown={e=>{if (e.target===e.currentTarget) start(e)}} onPointerMove={move}
      onLostPointerCapture={end} onPointerUp={end} onPointerCancel={end}>
    <div className="scene" style={{transform:'translate('+x+'px,'+y+'px) scale('+zoom+')'}}>
      <svg className="links" aria-hidden="true">
        {cards.map(c=>{
          const parent=cards.find(p=>p.id===c.parent)
          if (!parent) return null
          const sign=c.x<parent.x?-1:1
          const a=parent.x*dx+sign*paperWidth(parent)/2,b=c.x*dx-sign*paperWidth(c)/2,m=(a+b)/2
          const sy=topOf(parent)+(anchors[c.id] ?? Math.min(150,paperHeight(parent)/2))
          const ey=topOf(c)+Math.min(90,paperHeight(c)/2)
          return <g key={c.id}><path d={'M'+a+' '+sy+' C'+m+' '+sy+' '+m+' '+ey+' '+b+' '+ey}/>
            <circle cx={a} cy={sy} r="6"/><circle cx={b} cy={ey} r="6"/></g>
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
          parent:card.parent,origin:card.branch,reveal:()=>{activate(card.id);setFocus(false);setCamera(center(card))},child:!!card.parent,current:active,focus:focus && active,
          setFocus,overview:()=>frame(cards),collapsed:!!card.collapsed,folds:card.folds,fold:(keys,all)=>setFolds(card,all,keys),expand:()=>{if(card.collapsed || card.folds?.length) setFolds(card,false)},fork:(request,background)=>fork(card,request,background)})}</NodeId.Provider>
        const top=topOf(card)
        return <section className={'paper '+(card.parent?'child':'root')+(active?' current':'')+(card.collapsed?' collapsed':'')} key={card.id} data-id={card.id}
          data-picked={!!choices?!!picked:undefined} data-synth={participating?(task?.review?'review':'pending'):undefined}
          aria-busy={participating && !task?.review}
          aria-label={card.parent?'子节点 '+index:'母节点'}
          style={{left:card.x*dx-paper/2,top,width:paper}}
          onPointerDownCapture={e=>{
            const el=e.target as Element
            if (e.button===0 && !task && (choices || (e.shiftKey && el.closest('.grip'))) && !el.closest('button,.resize-edge')) {
              e.preventDefault()
              e.stopPropagation()
              synthesis.toggle(card.id)
              return
            }
            activate(card.id)
          }} onFocusCapture={()=>activate(card.id)}>
          <div className="grip" onPointerDown={e=>{if (!(e.target as Element).closest('button')) start(e,card)}}>
            {choices && <button className="pick-node" aria-label="选择节点" aria-pressed={!!picked}
              onClick={()=>synthesis.toggle(card.id)}>{picked && <Icon name="check" size={15}/>}</button>}
            <span className="handle" aria-hidden="true"/>
            {!choices && !task && hasChildren && <button className="synth-action" title="整合全部下级节点，接受后移除这些节点"
              onClick={()=>void synthesis.start({intent:{kind:'absorb',id:card.id}})}><Icon name="converge" size={15}/>吸纳</button>}
            {!choices && !task && hasParent && <button className="synth-action" title="整合到上一级，接受后移除本节点"
              onClick={()=>void synthesis.start({intent:{kind:'merge',id:card.id}})}><Icon name="undo" size={15}/>归并</button>}
            {participating && <span className="synth-label">{task?.review?'待审阅':'整理中'}</span>}
            {!card.collapsed && hasParent && <button title="定位父节点" onClick={()=>{
              const parent=cards.find(p=>p.id===card.parent)
              if (parent) {activate(parent.id);setCamera(center(parent))}
            }}>↖ <span><QuotePreview text={card.quote || '上一级'}/></span></button>}
            <button className="center-node" title="居中阅读" onClick={()=>setCamera(center(card))}><Icon name="focus" size={15}/></button>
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
    {!focus && cards.length>0 && <div className="tools line" aria-label="画布工具" title="双指平移 · 捏合缩放 · 双击节点边缘恢复默认宽度">
      <button aria-label="缩小" onClick={()=>scale(1/1.2)}>−</button>
      <button title="居中当前节点并恢复比例" onClick={()=>setCamera(center(selected))}>{Math.round(zoom*100)}%</button>
      <button aria-label="放大" onClick={()=>scale(1.2)}><Icon name="plus" size={16}/></button>
      <i/>
      {trash.length>0 && <button title="已删除节点" onClick={()=>setRecycling(true)}><Icon name="trash"/>{trash.length}</button>}
      <Find/>
      <button title="适应全部节点" onClick={()=>frame(cards)}><Icon name="board" size={16}/>全览</button>
    </div>}
    {(cards.length ? !locked.has(selected.id) : inDsh) && <PasteBridge topic={root.id}
      snapshot={()=>[...registry.values()].flatMap(n=>n.fragments())}
      create={cards.length?item=>fork(selected,{...item,quote:item.content.title,branch:'',turn:0},false):undefined}/>}
    {failed && <div className="toast" role="alert">画布位置未能保存，请先导出重要节点。</div>}
    {synthesis.controls}
  </div>
}
