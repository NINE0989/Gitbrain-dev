import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {QuotePreview} from './features/document/QuotePreview.tsx'
import './routeMap.css'

export type RouteNode={id:string; parent?:string; title:string; rank:number}
type Edge={id:string; path:string}
type Props={
  nodes:RouteNode[]
  selected:string
  open:(id:string)=>void
  fit:(width:number,height:number)=>void
}

// Reading order is independent of where the user dragged a document.
function forest(nodes:RouteNode[]) {
  const groups=new Map<string|undefined,RouteNode[]>()
  const ids=new Set(nodes.map(n=>n.id))
  for(const node of nodes) {
    const key=node.parent && ids.has(node.parent)?node.parent:undefined
    const group=groups.get(key) ?? []
    group.push(node)
    groups.set(key,group)
  }
  for(const group of groups.values()) group.sort((a,b)=>a.rank-b.rank)
  return groups
}

export function RouteMap({nodes,selected,open,fit}:Props) {
  const root=useRef<HTMLDivElement>(null)
  const [edges,setEdges]=useState<Edge[]>([])
  const groups=useMemo(()=>forest(nodes),[nodes])
  const visited=new Set<string>()
  function render(node:RouteNode):React.ReactNode {
    if(visited.has(node.id)) return null
    visited.add(node.id)
    const children=groups.get(node.id)
    return <div key={node.id} className="route-row">
      <button className="route-title" data-route={node.id} aria-current={selected===node.id}
        title={node.title} onClick={()=>open(node.id)}>
        <span><QuotePreview text={node.title}/></span>
      </button>
      {children && <div className="route-children">{children.map(render)}</div>}
    </div>
  }
  useLayoutEffect(()=>{
    const el=root.current!
    const buttons=new Map(Array.from(el.querySelectorAll<HTMLButtonElement>('[data-route]'),b=>[b.dataset.route!,b]))
    // All buttons share the same offset parent, so zoom and pan never affect the paths.
    function measure() {
      setEdges(nodes.flatMap(({id,parent})=>{
        const a=parent && buttons.get(parent), b=buttons.get(id)
        if(!a || !b) return []
        const x=a.offsetLeft+a.offsetWidth,y=a.offsetTop+a.offsetHeight/2
        const u=b.offsetLeft,v=b.offsetTop+b.offsetHeight/2,m=(x+u)/2
        return [{id,path:'M'+x+' '+y+' C'+m+' '+y+' '+m+' '+v+' '+u+' '+v}]
      }))
      fit(el.offsetWidth,el.offsetHeight)
    }
    const observer=new ResizeObserver(measure)
    for(const button of buttons.values()) observer.observe(button)
    measure()
    return ()=>observer.disconnect()
  },[nodes,fit])
  return <div ref={root} className="route-tree" role="navigation" aria-label="探索路线图">
    <svg aria-hidden="true">{edges.map(e=><path key={e.id} d={e.path} data-active={e.id===selected}/>)}</svg>
    {groups.get(undefined)?.map(render)}
    {nodes.filter(n=>!visited.has(n.id)).map(render)}
  </div>
}
