// In board pixels before zoom. x is the centre, y the top edge.
export type Geometry = {
  id:string; parent?:string; auto:boolean; resting?:boolean; x:number; y:number; width:number; height:number
  entry:number; source:number; rank:number
}
const gap=32
export const gutter=86
const intersectsColumn=(a:Geometry,b:Geometry)=>Math.abs(a.x-b.x)<(a.width+b.width)/2+12

export function arrange(nodes:Geometry[]) {
  const placed=new Map<string,Geometry>()
  const remaining=new Set(nodes)
  const ids=new Set(nodes.map(n=>n.id))
  // Reserve all manual positions before processing even the oldest branch.
  for (const n of nodes) if (!n.auto) {
    placed.set(n.id,n)
    remaining.delete(n)
  }
  // A manual move leaves the rest of the board at its last screen positions.
  // Only displaced automatic cards yield. Explicit auto-layout clears these baselines.
  const resting=[...remaining].filter(n=>n.resting).sort((a,b)=>a.y-b.y)
  for (const node of resting) {
    const r={...node}
    for (const other of [...placed.values()].sort((a,b)=>a.y-b.y)) {
      // Restored coordinates can differ from an exact gap by a fraction of a pixel.
      if (!intersectsColumn(r,other) || r.y+r.height+gap<=other.y+.01 || r.y>=other.y+other.height+gap-.01) continue
      r.y=other.y+other.height+gap
    }
    placed.set(node.id,r)
    remaining.delete(node)
  }
  while (remaining.size) {
    const row:Geometry[]=[]
    for (const n of remaining) {
      const parent=n.parent && placed.get(n.parent)
      if (parent) {
        row.push({...n,x:parent.x+(parent.width+n.width)/2+gutter,y:parent.y+n.source-n.entry})
      } else if (!n.parent || !ids.has(n.parent)) row.push({...n})
    }
    // Also terminate on a malformed cycle in old local data.
    if (!row.length) row.push({...remaining.values().next().value!})
    row.sort((a,b)=>(a.y+a.entry)-(b.y+b.entry) || a.rank-b.rank)
    for (const [i,node] of row.entries()) {
      const next=row[i+1]
      // Borrow at most 22px from the free space above a crowded pair.
      if (next && node.parent===next.parent && intersectsColumn(node,next))
        node.y-=Math.min(22,Math.max(0,(node.y+node.height+gap-next.y)/2))
      let floor=-Infinity
      const obstacles:Geometry[]=[]
      for (const other of placed.values()) {
        if (!intersectsColumn(other,node)) continue
        if (other.auto && other.parent===node.parent) floor=Math.max(floor,other.y+other.height+gap)
        else obstacles.push(other)
      }
      node.y=Math.max(node.y,floor)
      for (const other of obstacles.sort((a,b)=>a.y-b.y)) {
        if (node.y+node.height+gap>other.y && node.y<other.y+other.height+gap) node.y=other.y+other.height+gap
      }
      placed.set(node.id,node)
    }
    for (const n of remaining) if (placed.has(n.id)) remaining.delete(n)
  }
  return placed
}

export type Measure={height:number;entry:number;marks:Record<string,{offset:number;rank:number;folded:boolean}>}

export function measurePaper(paper:HTMLElement):Measure {
  const box=paper.getBoundingClientRect()
  const unit=paper.offsetWidth/box.width
  const middle=(rect:DOMRect)=>Math.round((rect.top+rect.height/2-box.top)*unit*10)/10
  const title=paper.querySelector('input.title')?.getClientRects()[0]
  const entry=title ? middle(title) : 68
  const marks:Measure['marks']={}
  const ordered=paper.querySelectorAll<HTMLElement>('.prose [data-branch]')
  ordered.forEach((mark,rank)=>{
    const key=mark.dataset.branch!
    if (marks[key]) return
    let line=mark.getClientRects()[0]
    const widget=mark.previousElementSibling
    if (!line && widget?.matches('.math-view')) line=widget.getClientRects()[0]
    const folded=!!mark.closest('.section-hidden')
    // Sections can be nested. Skip headings hidden by an outer fold.
    if (!line) {
      let block=mark.closest('.prose > *')
      while (block) {
        if (block.matches('h1,h2,h3,h4,h5,h6') && block.getClientRects().length) {
          line=block.getClientRects()[0]
          break
        }
        block=block.previousElementSibling
      }
    }
    marks[key]={offset:line ? middle(line) : entry,rank,folded}
  })
  return {height:paper.offsetHeight,entry,marks}
}

// During a V4 drag, selected cards and existing manual positions are obstacles.
// Reflow automatic neighbours only in their own columns, from their baselines.
export function avoidOverlap(nodes:Geometry[],ids:string[],delta:{x:number;y:number}) {
  const moving=new Set(ids)
  return arrange(nodes.map(n=>moving.has(n.id)
    ? {...n,auto:false,x:n.x+delta.x,y:n.y+delta.y}
    : {...n,resting:true}))
}
