import {useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react'
import {Icon} from '../../icons.tsx'
import {curve,fitGraph,graphLabels,graphLayout,loopDirection,zoomAt,type Camera,type GraphEdge,type GraphNode,type Point} from './graphLayout.ts'
import './graph.css'

export type {GraphNode,GraphEdge} from './graphLayout.ts'
type Props={
  nodes:GraphNode[];edges:GraphEdge[];selected:string
  onNode:(id:string)=>void;onEdge:(id:string)=>void
}
type Target={node?:string;edge?:string}
type Drag=Point & {node?:string;position?:Point;view:Camera;moved:boolean}
function keyboard(e:KeyboardEvent,action:()=>void) {
  if(e.key==='Enter'||e.key===' '){e.preventDefault();action()}
}

export function KnowledgeGraph({nodes,edges,selected,onNode,onEdge}:Props) {
  const plot=useRef<SVGSVGElement>(null)
  const [bounds,measure]=useState({width:600,height:450})
  const {width,height}=bounds
  const layout=useMemo(()=>graphLayout(nodes,edges),[nodes,edges])
  const home=fitGraph(layout.vertices,width,height)
  const [camera,move]=useState<Camera>()
  const [positions,place]=useState<Map<string,Point>>(()=>new Map())
  const [hover,highlight]=useState<Target>({})
  const pointers=useRef(new Map<number,Point>())
  const drag=useRef<Drag|null>(null)
  const view=camera??home
  const minScale=home.scale*.45
  const center={x:width/2,y:height/2}
  const projected=layout.vertices.map(node=>{
    const {x,y}=positions.get(node.id)??node
    const radius=node.radius*Math.min(1,Math.sqrt(view.scale/.8))
    return {...node,x:view.x+view.scale*x,y:view.y+view.scale*y,radius}
  })
  const byId=new Map(projected.map(p=>[p.id,p]))
  const focus=hover.node??selected
  const near=new Map(projected.map(p=>[p.id,[] as Point[]]))
  for (const {from,to} of layout.links) if (from!==to) {
    near.get(from)!.push(byId.get(to)!)
    near.get(to)!.push(byId.get(from)!)
  }
  const loops=new Map<string,number>()
  const related=new Set<string>()
  const lines=layout.links.map(link=>{
    const from=byId.get(link.from)!,to=byId.get(link.to)!
    const lit=hover.edge?hover.edge===link.id:from.id===focus||to.id===focus
    if (lit){related.add(from.id);related.add(to.id)}
    const name=from.title+' 与 '+to.title+' 的关联'+(link.label?' · '+link.label:'')+(link.stale?' · 待核对':'')
    if (from===to && !loops.has(from.id)) {
      const close=projected.filter(p=>p!==from && Math.hypot(p.x-from.x,p.y-from.y)<82)
      loops.set(from.id,loopDirection(from,[...near.get(from.id)!,...close],width,height))
    }
    const path=curve(from,to,link.index,link.count,loops.get(from.id))
    if (from===to) near.get(from.id)!.push(path)
    const note=[link.label,link.stale?'待核对':''].filter(Boolean).join(' · ')
    return {...link,...path,name,lit,note}
  })
  const labels=graphLabels(projected,focus,width,height,near)

  function reset(){move(undefined);place(new Map());highlight({})}
  useLayoutEffect(()=>{
    const svg=plot.current!
    const observer=new ResizeObserver(([entry])=>{
      if (!entry || entry.contentRect.width===0) return
      const {width,height}=entry.contentRect
      measure({width,height})
      move(undefined)
    })
    observer.observe(svg)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    const svg=plot.current!
    function wheel(e:WheelEvent) {
      e.preventDefault()
      const box=svg.getBoundingClientRect()
      const point={x:e.clientX-box.left,y:e.clientY-box.top}
      const pan=!e.ctrlKey&&!e.metaKey&&e.deltaMode===0&&(e.deltaX!==0||Math.abs(e.deltaY)<48)
      const speed=e.ctrlKey ? .016 : e.deltaMode===0 ? .002 : .04
      const factor=Math.exp(-Math.sign(e.deltaY)*Math.min(.25,Math.abs(e.deltaY)*speed))
      move(current=>{
        const c=current??home
        return pan?{...c,x:c.x-e.deltaX,y:c.y-e.deltaY}:zoomAt(c,point,factor,minScale)
      })
    }
    svg.addEventListener('wheel',wheel,{passive:false})
    return ()=>svg.removeEventListener('wheel',wheel)
  },[home.x,home.y,home.scale])

  function start(e:PointerEvent<SVGSVGElement>) {
    if(e.button!==0) return
    const target=e.target as Element
    target.setPointerCapture(e.pointerId)
    const node=target.closest('[data-node]')?.getAttribute('data-node')??undefined
    const point={x:e.clientX,y:e.clientY}
    pointers.current.set(e.pointerId,point)
    if(pointers.current.size>1) {
      if(drag.current) drag.current.moved=true
      return
    }
    drag.current={...point,view,node,position:node?byId.get(node):undefined,moved:false}
  }
  function slide(e:PointerEvent<SVGSVGElement>) {
    const active=drag.current,contacts=pointers.current
    if(!active || !contacts.has(e.pointerId)) return
    const old=contacts.get(e.pointerId)!
    const point={x:e.clientX,y:e.clientY}
    contacts.set(e.pointerId,point)
    if(contacts.size>1) {
      const other=[...contacts].find(([id])=>id!==e.pointerId)![1]
      const factor=Math.hypot(point.x-other.x,point.y-other.y)/Math.max(1,Math.hypot(old.x-other.x,old.y-other.y))
      const rect=e.currentTarget.getBoundingClientRect()
      const fixed={x:other.x-rect.left,y:other.y-rect.top}
      move(c=>zoomAt(c??home,fixed,factor,minScale))
      return
    }
    const dx=point.x-active.x,dy=point.y-active.y
    if(!active.moved && Math.hypot(dx,dy)<4) return
    active.moved=true
    const c=active.view
    if(active.node && active.position) {
      const p=active.position
      place(new Map(positions).set(active.node,{x:(p.x+dx-c.x)/c.scale,y:(p.y+dy-c.y)/c.scale}))
    } else move({...c,x:c.x+dx,y:c.y+dy})
  }
  function end(e:PointerEvent<SVGSVGElement>) {
    const contacts=pointers.current
    contacts.delete(e.pointerId)
    const remaining=contacts.values().next().value
    if(remaining) drag.current={...remaining,view,moved:true}
    if(e.pointerType!=='mouse') highlight({})
  }
  function select(id:string,choose:(id:string)=>void,detail:number) {
    if(!detail || !drag.current?.moved) choose(id)
  }
  function reveal(p:Point) {
    if(p.x<30||p.x>width-30||p.y<30||p.y>height-50)
      move({...view,x:view.x+center.x-p.x,y:view.y+center.y-p.y})
  }
  return <div className="knowledge-graph">
    <svg ref={plot} role="group" aria-label="话题关系图" onPointerDown={start} onPointerMove={slide}
      onPointerUp={end} onPointerCancel={end} onPointerLeave={()=>highlight({})}>
      {lines.map(({id,name,lit,d,stale,x,y})=>
        <g key={id} data-edge={id} data-lit={lit} data-stale={stale} role="button" tabIndex={0} aria-label={name}
          onClick={e=>select(id,onEdge,e.detail)} onKeyDown={e=>keyboard(e,()=>onEdge(id))}
          onPointerEnter={()=>highlight({edge:id})} onPointerLeave={()=>highlight({})}
          onFocus={e=>{if(e.currentTarget.matches(':focus-visible')){highlight({edge:id});reveal({x,y})}}}
          onBlur={()=>highlight({})}>
          <title>{name}</title>
          <path className="kg-stroke" d={d}/>
          <path className="kg-hit" d={d}/>
        </g>)}
      {[...projected].reverse().map(({id,title,x,y,radius:r,degree})=>{
        const label=labels.get(id)
        return <g key={id} role="button" tabIndex={0} data-node={id} aria-label={title} aria-pressed={id===selected}
          data-lit={related.has(id)||focus===id} data-orphan={!degree} data-focus={focus===id}
          onPointerEnter={()=>highlight({node:id})} onPointerLeave={()=>highlight({})}
          onFocus={e=>{if(e.currentTarget.matches(':focus-visible')){highlight({node:id});reveal({x,y})}}}
          onBlur={()=>highlight({})}
          onClick={e=>select(id,onNode,e.detail)} onKeyDown={e=>keyboard(e,()=>onNode(id))}>
          <title>{title} · {degree} 条关联</title>
          <circle cx={x} cy={y} r={Math.max(r+7,16)} fill="transparent"/>
          <circle className="kg-halo" cx={x} cy={y} r={r+5}/>
          <circle className="kg-dot" cx={x} cy={y} r={r}/>
          {label && <text x={label.x} y={label.y}>{label.text}</text>}
        </g>
      })}
      {lines.map(({id,note,lit,x,y,from,to})=>{
        if (!note) return null
        const active=hover.edge===id
        if (!active) {
          if (!lit || lines.length>5 || note.length>8 || from===to) return null
          if (projected.some(p=>Math.abs(x-p.x)<note.length*6+p.radius+8 && Math.abs(y-p.y)<p.radius+16)) return null
          for(const label of labels.values())
            if (Math.abs(label.x-x)<label.text.length*7+note.length*6 && Math.abs(label.y-y)<22) return null
        }
        return <text key={id} className="kg-note" x={x} y={active?Math.max(12,y-14):y}>{note}</text>
      })}
    </svg>
    {!nodes.length?<span>还没有可展示的话题</span>:
      <div className="kg-tools">
        <button type="button" aria-label="缩小图谱" title="缩小图谱" disabled={view.scale<=minScale}
          onClick={()=>move(zoomAt(view,center,1/1.3,minScale))}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M3 8H13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
        </button>
        <button type="button" aria-label="放大图谱" title="放大图谱" disabled={view.scale>=6}
          onClick={()=>move(zoomAt(view,center,1.3,minScale))}><Icon name="plus"/></button>
        <button type="button" aria-label="重置图谱" title="重置图谱位置和缩放" onClick={reset}><Icon name="focus"/></button>
      </div>}
  </div>
}
