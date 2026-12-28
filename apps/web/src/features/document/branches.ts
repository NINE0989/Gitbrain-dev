import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Extension, type Editor, type EditorEvents } from '@tiptap/react'
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state'
import { isHistoryTransaction } from '@tiptap/pm/history'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Attachment, Branch, BranchMark } from '@gitbrain/runtime'
import type { Scope } from './Manuscript.tsx'
import type { Turn } from './context.ts'

type Doc=Editor['state']['doc']
// Keep the retry inputs on the in-memory job. Never spread them into a Branch
// (branches are persisted and can also be included in later model context).
type Question={
  input:string; quote:string; excerpt:string; turn:number; expand:boolean; files:Attachment[]
}
type Job=Question & {anchor:Branch; controller:AbortController; error?:string}
export type { Branch } from '@gitbrain/runtime'

const key = new PluginKey<DecorationSet>('gitbrain-branches')
export const BranchMarks=Extension.create({
  name:'branchMarks',
  addProseMirrorPlugins(){
    return [new Plugin({
      key,
      state:{
        init:()=>DecorationSet.empty,
        apply(tr,marks) {
          const rows:Branch[] | undefined=tr.getMeta(key)
          if (!rows) return marks.map(tr.mapping,tr.doc)
          return DecorationSet.create(tr.doc,rows.filter(b=>isActive(tr.doc,b)).map(b=>
            Decoration.inline(b.from,b.to,{class:'branch-mark'+(b.status?' branch-'+b.status:''),'data-branch':b.id,
              'data-custom-mark':b.mark?'true':'false','data-tone':b.mark?.tone??'yellow','data-mark':b.mark?.style??'fill',
              'data-script':/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(b.text)?'cjk':'other',
              'aria-description':b.status==='pending'?'正在生成，点击查看':b.status==='failed'?'生成失败，点击重试':'打开局部分支'})))
        }
      },
      props:{ decorations(state){return key.getState(state)} }
    })]
  }
})

function read(doc:Doc,from:number,to:number) {
  return doc.textBetween(from,to,'\n',n=>n.type.name==='hardBreak'?'\n':'')
}
function matches(doc:Doc,b:Branch) {
  return b.from>=0 && b.to<=doc.content.size && b.from<b.to && read(doc,b.from,b.to)===b.text
}
export function isActive(doc:Doc,b:Branch) {
  return !b.merged && !b.detached && matches(doc,b)
}
function context(doc:Doc,from:number,to:number) {
  return {before:read(doc,Math.max(0,from-32),from),after:read(doc,to,Math.min(doc.content.size,to+32))}
}
function placed(doc:Doc,b:Branch,from:number,to:number):Branch {
  const next={...b,from,to,detached:false,...context(doc,from,to)}
  return !b.detached && b.from===from && b.to===to && b.before===next.before && b.after===next.after ? b : next
}

// Use the transaction mapping for ordinary edits. On a complete document replacement
// (source mode, version restore), require matching nearby text as well as the quote.
function relocate(doc:Doc,b:Branch,tr?:Transaction):Branch {
  if (b.merged) return b
  if (tr && !b.detached) {
    const from=tr.mapping.mapResult(b.from,1), to=tr.mapping.mapResult(b.to,-1)
    if (!from.deleted && !to.deleted && matches(doc,{...b,from:from.pos,to:to.pos}))
      return placed(doc,b,from.pos,to.pos)
  }
  const near=(from:number,to:number)=>{
    const c=context(doc,from,to)
    return (!b.before && !b.after) ||
      (!!b.before && c.before.endsWith(b.before.slice(-16))) ||
      (!!b.after && c.after.startsWith(b.after.slice(0,16)))
  }
  if (matches(doc,b) && near(b.from,b.to)) return placed(doc,b,b.from,b.to)
  const hits:{from:number;to:number}[]=[]
  doc.descendants((node,pos)=>{
    if (!node.isTextblock || hits.length>1) return
    const text=read(doc,pos+1,pos+node.nodeSize-1)
    const first=b.text.split('\n')[0]!
    if (!first) return false
    for (let i=text.indexOf(first);i!==-1 && hits.length<2;i=text.indexOf(first,i+1)) {
      const from=pos+1+i, to=from+(b.to-b.from)
      if (matches(doc,{...b,from,to}) && near(from,to)) hits.push({from,to})
    }
    return false
  })
  if (hits.length===1) return placed(doc,b,hits[0]!.from,hits[0]!.to)
  return b.detached ? b : {...b,detached:true}
}

function prefixFor(id:string) {return 'gitbrain:branch:1:'+id+':'}
function readAll(prefix:string,doc:Doc) {
  const list:Branch[]=[]
  for (const name of Object.keys(localStorage)) {
    if (!name.startsWith(prefix)) continue
    const b=JSON.parse(localStorage.getItem(name)!) as Branch
    if (b && prefix+b.id===name && b.text && b.turns?.length) list.push(relocate(doc,b))
  }
  return list.sort((a,b)=>b.updated-a.updated)
}

export function useBranches(editor:Editor,id:string) {
  const prefix=prefixFor(id)
  const [failed,setFailed]=useState(false)
  const [rows,setRows]=useState<Branch[]>([])
  // Requests belong to the node, not to the popover. Only completed turns
  // enter persistent storage. Different selections can run independently.
  const tasks=useRef(new Map<string,Job>())
  const [jobs,setJobs]=useState<Job[]>([])
  function stop(id:string) {
    const job=tasks.current.get(id)
    if (!job) return
    job.controller.abort()
    tasks.current.delete(id)
    setJobs([...tasks.current.values()])
  }
  function begin(scope:Scope,branch:Branch|undefined,question:Question) {
    const {from,to,text}=scope
    const anchor=branch ?? {id:crypto.randomUUID(),from,to,text,...context(scope.snapshot,from,to),turns:[],updated:Date.now()}
    const prior=tasks.current.get(anchor.id)
    if (prior && !prior.error) return
    const job:Job={...question,anchor,controller:new AbortController()}
    tasks.current.set(anchor.id,job)
    setJobs([...tasks.current.values()])
    return job
  }
  function finish(job:Job,error?:string) {
    if (tasks.current.get(job.anchor.id)!==job) return
    if (error) tasks.current.set(job.anchor.id,{...job,error})
    else tasks.current.delete(job.anchor.id)
    setJobs([...tasks.current.values()])
  }
  const visible=useMemo(()=>[
    ...jobs.map(job=>({...job.anchor,status:job.error?'failed' as const:'pending' as const})),
    ...rows.filter(b=>!jobs.some(job=>job.anchor.id===b.id))
  ],[rows,jobs])
  const merges=useRef<{before:Doc; after:Doc; original:Branch}[]>([])
  useLayoutEffect(()=>{
    try { setRows(readAll(prefix,editor.state.doc)) } catch {setFailed(true)}
    const track=({transaction:tr}:EditorEvents['transaction'])=>{
      if (!tr.docChanged) return
      for (const id of tasks.current.keys()) stop(id)
      const history=isHistoryTransaction(tr) && merges.current.findLast(m=>
        (tr.before.eq(m.after) && tr.doc.eq(m.before)) || (tr.before.eq(m.before) && tr.doc.eq(m.after)))
      const now=Date.now()
      setRows(old=>{
        if (!old.length) return old
        const next=old.map(b=>{
          if (history && history.original.id===b.id && history.original.turns.length===b.turns.length) {
            const merged=tr.doc.eq(history.after)
            return {...history.original,merged,updated:now}
          }
          return relocate(tr.doc,b,tr)
        })
        return next.some((b,i)=>b!==old[i]) ? next : old
      })
    }
    editor.on('transaction',track)
    return ()=>{
      editor.off('transaction',track)
      for (const job of tasks.current.values()) job.controller.abort()
      tasks.current.clear()
    }
  },[editor,prefix])

  useLayoutEffect(()=>{
    editor.view.dispatch(editor.state.tr.setMeta(key,visible).setMeta('addToHistory',false))
  },[editor,visible])
  useEffect(()=>{
    function sync(e:StorageEvent) {
      if (!e.key?.startsWith(prefix)) return
      const name=e.key.slice(prefix.length)
      if (!e.newValue) {stop(name);setRows(old=>old.filter(b=>b.id!==name)); return}
      try {
        const next=JSON.parse(e.newValue) as Branch
        const located=relocate(editor.state.doc,next)
        setRows(old=>{
          const prior=old.find(b=>b.id===name)
          if (prior && prior.updated>=next.updated) return old
          return [located,...old.filter(b=>b.id!==name)]
        })
      } catch {setFailed(true)}
    }
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[editor,prefix])
  useEffect(()=>{
    try {
      for (const b of rows) {
        const name=prefix+b.id
        const prior=localStorage.getItem(name)
        if (prior && JSON.parse(prior).updated>b.updated) continue
        const value=JSON.stringify(b)
        if (prior!==value) localStorage.setItem(name,value)
      }
      if (rows.length) setFailed(false)
    } catch {setFailed(true)}
  },[prefix,rows])

  function remember(scope:Scope,turn:Turn,id:string) {
    if (scope.snapshot!==editor.state.doc) return
    const {from,to,text}=scope
    setRows(old=>{
      const previous=old.find(b=>isActive(scope.snapshot,b) && b.from===from && b.to===to)
      const row:Branch={id:previous?.id ?? id,mark:previous?.mark,from,to,text,...context(scope.snapshot,from,to),
        turns:[...(previous?.turns ?? []),turn],updated:Date.now()}
      return [row,...old.filter(b=>b.id!==row.id)]
    })
  }
  function restyle(id:string,mark:BranchMark) {
    const updated=Date.now()
    setRows(old=>old.map(b=>b.id===id ? {...b,mark,updated} : b))
  }
  function merge(original:Branch,before:Doc) {
    merges.current=[...merges.current.slice(-15),{original,before,after:editor.state.doc}]
    setRows(old=>old.map(b=>b.id===original.id ? {...original,merged:true,updated:Date.now()} : b))
  }
  function remove(id:string) {
    stop(id)
    try {localStorage.removeItem(prefix+id)}
    catch {setFailed(true); return false}
    merges.current=merges.current.filter(m=>m.original.id!==id)
    setRows(old=>old.filter(b=>b.id!==id))
    return true
  }
  return {rows:visible,failed,remember,remove,merge,restyle,begin,stop,finish,job:(id?:string)=>id?tasks.current.get(id):undefined}
}
