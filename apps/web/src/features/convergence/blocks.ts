import type {Node} from '@tiptap/pm/model'

export type Block={node:Node;pos:number;index:number}
export function blocks(doc:Node) {
  const result:Block[]=[]
  doc.forEach((node,pos,index)=>result.push({node,pos,index}))
  return result
}

// Align whole top-level nodes. A list, code fence or display equation must
// never be split in the middle of its Markdown syntax. Match by structure,
// including marks, not by textContent (which loses e.g. link targets).
export function align(before:Block[],after:Block[]) {
  const same=(i:number,j:number)=>before[i]!.node.eq(after[j]!.node)
  const matches:{a:number;b:number}[]=[]
  let start=0,a=before.length,b=after.length
  while (start<a && start<b && same(start,start)) {
    matches.push({a:start,b:start})
    start++
  }
  while (a>start && b>start && same(a-1,b-1)) {a--;b--}
  // Longest common subsequence via increasing positions in the old draft.
  // Process duplicate matches backwards so a block can be matched only once.
  type Match={a:number;b:number;previous?:Match}
  const ends:Match[]=[]
  const positions=new Map<string,number[]>()
  const key=(item:Block)=>JSON.stringify(item.node.toJSON())
  for (let i=start;i<a;i++) {
    const id=key(before[i]!)
    if (!positions.has(id)) positions.set(id,[])
    positions.get(id)!.push(i)
  }
  for (let j=start;j<b;j++) {
    const candidates=positions.get(key(after[j]!))
    if (!candidates) continue
    for (let k=candidates.length-1;k>=0;k--) {
      const i=candidates[k]!
      let lo=0,hi=ends.length
      while(lo<hi) {
        const mid=(lo+hi)>>>1
        if (ends[mid]!.a<i) lo=mid+1
        else hi=mid
      }
      if (ends[lo]?.a!==i) ends[lo]={a:i,b:j,previous:ends[lo-1]}
    }
  }
  const middle:Match[]=[]
  for(let m=ends.at(-1);m;m=m.previous) middle.push(m)
  matches.push(...middle.reverse())
  // The final sentinel closes the last changed range.
  while (a<=before.length) matches.push({a:a++,b:b++})
  const changes:{fromA:number;toA:number;fromB:number;toB:number}[]=[]
  let fromA=0,fromB=0
  for(const {a:toA,b:toB} of matches) {
    if (toA>fromA || toB>fromB) changes.push({fromA,toA,fromB,toB})
    fromA=toA+1
    fromB=toB+1
  }
  return changes
}
