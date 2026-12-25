import {useMemo,useState} from 'react'
import {resolvePoint,type KnowledgePoint} from '@gitbrain/runtime'
import {KnowledgeGraph,type GraphEdge} from './KnowledgeGraph.tsx'
import {connections,jump,notify,unlink,type Connection} from './points.ts'
import {linkPrefix,pair,readLink,type IndexedTopic} from './topics.ts'
import './graphPanel.css'

type Edge=GraphEdge & {point?:Connection;reason?:string;quotes?:string[]}
export function GraphPanel({entries,initial,close,browse}:{
  entries:IndexedTopic[];initial?:string;close:()=>void;browse:(id:string)=>void
}) {
  const [selected,select]=useState(initial??'')
  const [chosen,choose]=useState('')
  const [revision,update]=useState(0)
  const [error,warn]=useState('')
  const {nodes,edges,pages,byId}=useMemo(()=>{
    const byId=new Map(entries.map(t=>[t.id,t]))
    const pages=entries.flatMap(t=>t.pages)
    const nodes=entries.map(({id,title})=>({id,title}))
    const edges:Edge[]=[]
    for(const point of connections()) {
      const from=point.from.topic,to=point.to.topic
      if(!byId.has(from)||!byId.has(to)) continue
      const stale=!resolvePoint(point.from,pages)||!resolvePoint(point.to,pages)
      edges.push({id:point.id,from,to,point,stale,label:point.verdict?.relation??point.via,reason:point.verdict?.reason})
    }
    for(const key of Object.keys(localStorage)) if(key.startsWith(linkPrefix)) {
      const [x,y]=key.slice(linkPrefix.length).split(':')
      const a=byId.get(x!),b=byId.get(y!)
      if(!a||!b||pair(a,b).key!==key) continue
      const link=readLink(a,b)
      if(link?.state!=='linked') continue
      const quotes=[a,b].map(t=>t.passages[link.positions?.[t.id]??-1]??'')
      edges.push({id:key,from:a.id,to:b.id,stale:link.version!==pair(a,b).version,
        label:link.verdict?.relation??'话题双链',reason:link.verdict?.reason,quotes})
    }
    return {nodes,edges,pages,byId}
  },[entries,revision])
  const links=edges.filter(e=>e.from===selected || e.to===selected)
  const edge=links.find(e=>e.id===chosen)??links[0]
  const title=(id:string)=>byId.get(id)?.title
  function pointLink(p:KnowledgePoint) {
    const live=resolvePoint(p,pages)
    if(!live) return <p>原文已变动，无法定位。</p>
    return <button className="kg-excerpt" onClick={()=>{close();jump(p)}}>
      <small>{title(p.topic)}{live.page.title!==title(p.topic)?' / '+live.page.title:''} ↗</small>
      <span>{p.quote}</span>
    </button>
  }
  function remove(item:Edge) {
    try {
      if(item.point) unlink(item.id)
      else {localStorage.removeItem(item.id);notify()}
      choose('');update(n=>n+1)
    } catch {warn('未能解除关联，请检查浏览器存储。')}
  }
  return <div className="kg-panel">
    <div className="kg-plot">
      <KnowledgeGraph nodes={nodes} edges={edges} selected={selected}
        onNode={id=>{select(id);choose('')}}
        onEdge={id=>{const item=edges.find(e=>e.id===id);if(item){select(item.from);choose(id)}}}/>
      <small>{nodes.length} 个话题 · {edges.length} 条关联</small>
    </div>
    <div className="kg-inspector">
      {selected?<><strong>{title(selected)}</strong>
        <div className="kg-actions">
          <a href={'#'+selected} onClick={close}>打开话题 ↗</a>
          <button onClick={()=>browse(selected)}>查找关联</button>
        </div>
        {edge?<>{links.length>1 && <select aria-label="查看其他关联" value={edge.id} onChange={e=>choose(e.target.value)}>
          {links.map((l,i)=><option key={l.id} value={l.id}>{i+1} · {title(l.from===selected?l.to:l.from)} · {l.label}</option>)}
        </select>}
          <b>{edge.label}{edge.stale?' · 待核对':''}</b>
          {!edge.stale && edge.reason && <p>{edge.reason}</p>}
          {edge.point?<>{pointLink(edge.point.from)}{pointLink(edge.point.to)}</>:
            [edge.from,edge.to].map((id,i)=><a key={id} className="kg-excerpt" href={'#'+id} onClick={close}>
              <small>{title(id)} ↗</small><span>{edge.quotes?.[i]}</span></a>)}
          <button className="kg-remove" onClick={()=>remove(edge)}>解除关联</button>
        </>:<p>选中正文，点击「关联」，即可连接另一处知识点。也可以在话题索引里确认整篇文稿的关联。</p>}
      </>:<p>从首页开启话题，写下第一个知识点。</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </div>
}
