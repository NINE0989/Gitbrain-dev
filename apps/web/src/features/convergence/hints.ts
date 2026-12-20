import {useContext,useEffect,useState} from 'react'
import {currentEntries,reviewCandidates,type RecordEntry} from '@gitbrain/runtime'
import {runtime,TopicContext} from '../intelligence/client.ts'

// Keep potential conflicts advisory. Only the author can replace or withdraw an entry.
export function useDecisionHints(input:string,log:RecordEntry[]) {
  const topic=useContext(TopicContext)
  const [items,setItems]=useState<RecordEntry[]>([])
  useEffect(()=>{
    setItems([])
    if (!input.trim() || !log.length) return
    const ticket=new AbortController()
    const timer=setTimeout(async()=>{
      const active=currentEntries(log).filter(row=>row.status==='active')
      const quick=reviewCandidates(input,log)
      setItems(quick.slice(0,4))
      const rows=active.map(x=>({id:x.id,node:x.node,label:x.scope,text:x.value}))
      const matches=await runtime(topic).search.retrieve(input,rows,{limit:4,signal:ticket.signal}).catch(()=>[])
      if (ticket.signal.aborted) return
      const ordered=matches.map(hit=>active.find(x=>x.id===hit.id)!)
      setItems([...new Set([...ordered,...quick])].slice(0,4))
    },300)
    return ()=>{clearTimeout(timer);ticket.abort()}
  },[input,log,topic])
  return items
}
