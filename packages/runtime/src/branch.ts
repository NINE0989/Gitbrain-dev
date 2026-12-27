export type Turn = {question:string;answer:string;quote?:string}
export type BranchMark = {
  tone:'rose'|'yellow'|'mint'|'blue'|'violet'
  style:'fill'|'underline'|'wave'
}
export type Branch = {
  id:string; text:string; from:number; to:number; before:string; after:string
  mark?:BranchMark
  turns:Turn[]; updated:number; status?:'pending'|'failed'; detached?:boolean; merged?:boolean
}

export function historyUntil(turns:readonly Turn[],index:number,limit=4) {
  return turns.slice(0,index+1).slice(-limit).map(t=>({
    question:t.quote ? '选文：'+t.quote+'\n'+t.question : t.question,answer:t.answer
  }))
}

// A pending, merged or detached thread must not silently re-enter current context.
export function openBranches(branches:readonly Branch[]) {
  return branches.filter(row=>!row.detached && !row.merged && !row.status && row.turns.length)
}
