import type {Geometry} from './nodeLayout.ts'

export type Point={x:number;y:number}
export type Position=Point & {source:number;entry:number}
export const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches
export const duration=245
export const easing='cubic-bezier(.2,.78,.25,1)'

// Moving cards and their curves share one paint pass. The drag preview never
// changes the saved layout or forces the document editors to render on pointermove.
export function renderer(board:HTMLElement,geometry:Map<string,Geometry>) {
  const papers=Array.from(board.querySelectorAll<HTMLElement>('.scene > .paper'))
  const edges=board.querySelectorAll<SVGGElement>('.links g')
  return (positions:Map<string,Position>)=>{
    for (const el of papers) {
      const id=el.dataset.id!,n=geometry.get(id),at=positions.get(id)
      if (!n || !at) continue
      const tx=at.x-n.x, ty=at.y-n.y
      el.style.transform=tx || ty ? 'translate('+tx+'px,'+ty+'px)' : ''
    }
    for (const edge of edges) {
      const node=geometry.get(edge.dataset.child!)!,parent=geometry.get(node.parent!)!
      const c=positions.get(node.id),p=positions.get(parent.id)
      if (!c || !p) continue
      const sign=c.x<p.x?-1:1
      const sameSide=Math.abs(c.x-p.x)<(parent.width+node.width)/2
      const a=p.x+sign*parent.width/2,b=c.x+(sameSide?sign:-sign)*node.width/2
      const sy=p.y+c.source,ey=c.y+c.entry
      // V4 follows the first marked line at its midpoint, outside the text.
      // Vertically stacked papers still need an exterior route.
      const mid=(a+b)/2
      const outer=(sign>0?Math.max(a,b):Math.min(a,b))+sign*64
      const control=sameSide?outer:mid
      edge.children[0]!.setAttribute('d',`M${a} ${sy} C${control} ${sy} ${control} ${ey} ${b} ${ey}`)
      for (const [i,x,y] of [[1,a,sy],[2,b,ey]] as const) {
        edge.children[i]!.setAttribute('cx',String(x))
        edge.children[i]!.setAttribute('cy',String(y))
      }
    }
  }
}

export function tween(from:Map<string,Position>,next:Map<string,Geometry>,remaining:number) {
  const positions=new Map<string,Position>()
  for (const n of next.values()) {
    const old=from.get(n.id)
    positions.set(n.id,!remaining || !old ? n : {
      x:n.x+(old.x-n.x)*remaining,y:n.y+(old.y-n.y)*remaining,
      source:n.source+(old.source-n.source)*remaining,entry:n.entry+(old.entry-n.entry)*remaining
    })
  }
  return positions
}

export function boxBetween(a:Point,b:Point) {
  return {left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)}
}

export function intersecting(board:HTMLElement,a:Point,b:Point) {
  const box=boxBetween(a,b)
  return Array.from(board.querySelectorAll<HTMLElement>('.scene > .paper')).filter(el=>{
    const r=el.getBoundingClientRect()
    return r.left<box.left+box.width && r.right>box.left && r.top<box.top+box.height && r.bottom>box.top
  }).map(el=>el.dataset.id!)
}
