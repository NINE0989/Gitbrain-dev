export type GraphNode={id:string; title:string}
export type GraphEdge={id:string; from:string; to:string; label?:string; stale?:boolean}
export type Point={x:number;y:number}
export type Camera=Point & {scale:number}
export type Vertex=GraphNode & Point & {degree:number; radius:number}
type Pair={from:Vertex;to:Vertex;edges:GraphEdge[]}

// Stable placement, independent of which topic is selected and of recent-list order.
// Relax the springs once per topology. Zoom and dragging never run the simulation.
export function graphLayout(nodes:GraphNode[],edges:GraphEdge[]) {
  const byId=new Map<string,Vertex>()
  for (const node of nodes) byId.set(node.id,{...node,x:0,y:0,degree:0,radius:6})
  const pairs=new Map<string,Pair>()
  for (const edge of edges) {
    const [a,b]=[edge.from,edge.to].sort()
    const from=byId.get(a!),to=byId.get(b!)
    if (!from || !to) continue
    const key=JSON.stringify([a,b])
    if (!pairs.has(key)) pairs.set(key,{from,to,edges:[]})
    pairs.get(key)!.edges.push(edge)
    from.degree++
    if (to!==from) to.degree++
  }
  const vertices=[...byId.values()].sort((a,b)=>b.degree-a.degree || a.id.localeCompare(b.id))
  vertices.forEach((p,i)=>{
    p.radius=6+Math.min(11,3*Math.sqrt(p.degree))
    const angle=vertices.length===2 ? -.18 : i*2.4+.5
    p.x=158*Math.sqrt(i)*Math.cos(angle)
    p.y=128*Math.sqrt(i)*Math.sin(angle)
  })
  const bundles=[...pairs.values()]
  const springs=bundles.filter(p=>p.from!==p.to)
  const ordered=[...vertices]
  function push(a:Vertex,b:Vertex,minimum:number,strength:number) {
    const dx=b.x-a.x || .001,dy=b.y-a.y
    const distance=Math.hypot(dx,dy)
    if (distance>=minimum) return
    const delta=(minimum-distance)*strength/distance
    a.x-=dx*delta; a.y-=dy*delta
    b.x+=dx*delta; b.y+=dy*delta
  }
  const iterations=vertices.length>250 ? 24 : 66
  for(let pass=0;pass<iterations;pass++){
    const attraction=1-pass/iterations
    for(const p of vertices) {p.x*=1-.008*attraction; p.y*=1-.013*attraction}
    for(const {from,to} of springs) {
      // Move the two endpoints together without multiplying the force for parallel edges.
      const dx=to.x-from.x,dy=to.y-from.y
      const force=.085*attraction/Math.sqrt(Math.max(from.degree,to.degree))
      from.x+=dx*force;from.y+=dy*force
      to.x-=dx*force;to.y-=dy*force
    }
    ordered.sort((a,b)=>a.x-b.x)
    for(let i=0;i<ordered.length;i++) {
      const a=ordered[i]!
      for(let j=i+1;j<ordered.length;j++) {
        const b=ordered[j]!
        if(b.x-a.x>205) break
        if(Math.abs(a.y-b.y)>205) continue
        push(a,b,205,.08*attraction)
        push(a,b,125,.42)
      }
    }
  }
  const links=bundles.flatMap(({from,to,edges})=>edges.map((edge,index)=>({
    ...edge,from:from.id,to:to.id,index,count:edges.length
  })))
  return {vertices,links}
}

export function fitGraph(vertices:Point[],width:number,height:number):Camera {
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
  for (const p of vertices) {
    x0=Math.min(x0,p.x);x1=Math.max(x1,p.x)
    y0=Math.min(y0,p.y);y1=Math.max(y1,p.y)
  }
  if (!vertices.length) return {x:width/2,y:height/2,scale:1}
  const side=Math.min(92,width*.19)
  const top=Math.min(76,height*.245)
  const scale=Math.min(1.72,(width-2*side)/Math.max(1,x1-x0),
    Math.max(1,height-top-90)/Math.max(1,y1-y0))
  return {x:(width-(x0+x1)*scale)/2,y:(height+top-90-(y0+y1)*scale)/2,scale}
}

export function zoomAt(view:Camera,point:Point,factor:number,min:number) {
  const scale=Math.max(min,Math.min(6,view.scale*factor))
  const ratio=scale/view.scale
  return {x:point.x-(point.x-view.x)*ratio,y:point.y-(point.y-view.y)*ratio,scale}
}

// Prefer a gap between neighbours for loops. Multiple internal links fan out
// instead of drawing the same loop several times.
export function loopDirection(node:Point,neighbours:Point[],width:number,height:number) {
  let best=-Infinity,angle=-Math.PI/2
  for(let i=0;i<12;i++) {
    const t=-Math.PI/2+i*Math.PI/6
    const dx=Math.cos(t),dy=Math.sin(t)
    const x=node.x+dx*60,y=node.y+dy*60
    if(x<14 || x>width-14 || y<14 || y>height-16) continue
    let cost=0
    for(const p of neighbours){
      const x=p.x-node.x,y=p.y-node.y
      cost=Math.max(cost,(x*dx+y*dy)/(Math.hypot(x,y)||1))
    }
    const score=1-cost-dy*.12
    if(score>best){best=score;angle=t}
  }
  return angle
}

export function curve(a:Point,b:Point,index:number,count:number,angle=-Math.PI/2) {
  const {x,y}=a
  if(a===b) {
    const theta=angle+(index-(count-1)/2)*Math.min(1.3,2*Math.PI/count)
    const dx=Math.cos(theta),dy=Math.sin(theta)
    const path=`M${x} ${y} c${dx*76+dy*48} ${dy*76-dx*48} ${dx*76-dy*48} ${dy*76+dx*48} 0 0`
    return {d:path,x:x+57*dx,y:y+57*dy}
  }
  const dx=b.x-x,dy=b.y-y
  const offset=(index-(count-1)/2)*24/(Math.hypot(dx,dy)||1)
  const cx=x+dx/2,cy=y+dy/2
  return {d:`M${x} ${y} Q${cx-2*dy*offset} ${cy+2*dx*offset} ${b.x} ${b.y}`,
    x:cx-dy*offset,y:cy+dx*offset}
}

type Box=Point & {w:number;h:number}
export function graphLabels(nodes:Vertex[],priority:string,width:number,height:number,near=new Map<string,Point[]>()) {
  const boxes:Box[]=nodes.map(({x,y,radius:r})=>({x,y,w:r+4,h:r+4}))
  const labels=new Map<string,Point & {text:string}>()
  for (const node of [...nodes].sort((a,b)=>Number(b.id===priority)-Number(a.id===priority))) {
    const {x,y,radius,id,title}=node
    let text='',length=0
    for(const char of title) {
      const step=char.codePointAt(0)!<128?8.5:14
      if(length+step>Math.min(150,width*.4)) {text+='…';length+=14;break}
      text+=char;length+=step
    }
    const w=length/2+6,h=12,gap=radius+7
    let best:Box|undefined, penalty=Infinity
    for (const [dx,dy] of [[0,gap+h],[0,-gap-h],[gap+w,0],[-gap-w,0]] as const) {
      const cx=Math.max(w+3,Math.min(width-w-3,x+dx)),cy=y+dy
      if(Math.abs(cx-x)>w+gap || cy<h || cy>height-h || (cy>height-58 && cx+w>width-132) ||
        (cy<46 && cx-w<165)) continue
      if(boxes.some(box=>Math.abs(box.x-cx)<box.w+w && Math.abs(box.y-cy)<box.h+h)) continue
      // Prefer the side where an edge will not run through the text.
      let cost=0
      for (const p of near.get(id)??[]) {
        const u=p.x-x,v=p.y-y
        if (u*dx+v*dy>0 && Math.abs(u*dy-v*(cx-x))<Math.abs(u)*h+Math.abs(v)*w) cost++
      }
      if (cost<penalty) {penalty=cost;best={x:cx,y:cy,w,h}}
      if (!cost) break
    }
    if(best) {
      labels.set(id,{x:best.x,y:best.y,text})
      boxes.push(best)
    }
  }
  return labels
}
