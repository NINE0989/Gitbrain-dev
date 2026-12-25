import type { EmbeddingPort, Fragment } from '@gitbrain/core/v1'
import { chunks, hybrid, type Query } from '@gitbrain/retrieval'

export type DraftQuery=Omit<Query,'question'|'related'>
export type Attachment={kind:'image'|'text';name:string;data:string}
export type AssistInput = {
  attachments?:Attachment[]
  action:'start'|'continue'|'selection'|'converge'
  instruction:string
  text?:string
  context:{label:string;text:string}[]
  turns:readonly {question:string;answer:string}[]
  query?:Omit<Query,'question'>
  webMode?:'off'|'auto'|'deep'
  integration?:boolean
  goal?:'knowledge'|'draft'|'decision'|'auto'
}

export function passages(query:DraftQuery):Fragment[] {
  return query.passages.flatMap(({text,heading},i)=>
    heading || !text.trim() || (query.selection && i>=query.selection.first && i<=query.selection.last)
      ? [] : [{id:String(i),node:'current',label:query.title,text}])
}

// An explicit "do not browse" always wins over a URL or a recency hint.
// Auto leaves the final tool decision to a capable remote model.
export function webPolicy(instruction:string,enabled:boolean) {
  if (!enabled || /(?:不(?:要|用|必|需|允许|准|得)?|禁止|关闭|无需|别|避免)\s*(?:使用|调用|进行)?(?:联网|上网|搜|查网|网络|浏览|访问)|仅(?:根据|使用|依据)(?:原文|所给|文稿|本文|选区)|(?:do not|don't|no|without)\s+(?:use\s+)?(?:web|brows|search|internet)/i.test(instruction)) return 'off'
  if (/深入调研|深度研究|深度搜索|deep research/i.test(instruction)) return 'deep'
  return 'auto'
}

export function harness(model?:EmbeddingPort, latency=350) {
  const search=hybrid(model)
  // Called on idle. Nothing here holds or invokes a remote model.
  async function warm(query:DraftQuery,signal:AbortSignal) {
    if (!model) return
    for(const {text} of passages(query).slice(0,128)) {
      signal.throwIfAborted()
      await model.embed(chunks(text).slice(0,8),{purpose:'document',signal})
    }
  }
  async function rank(query:DraftQuery,instruction:string,signal:AbortSignal) {
    if (!model || !query.passages.length) return []
    const hits=await search.retrieve(query.focus.slice(0,300)+' '+instruction,passages(query),{signal,limit:6})
    return hits.filter(x=>x.via!=='keyword').slice(0,3).map(x=>Number(x.id))
  }
  async function prepare(input:AssistInput,signal:AbortSignal,web=true):Promise<AssistInput> {
    const {query,instruction}=input
    signal.throwIfAborted()
    const webMode=webPolicy(instruction,web)
    if (!model || !query) return {...input,webMode}
    const timer=new AbortController()
    let handle:ReturnType<typeof setTimeout> | undefined
    try {
      const related=await Promise.race([
        rank(query,instruction,AbortSignal.any([signal,timer.signal])),
        new Promise<number[]>(resolve=>{handle=setTimeout(()=>resolve([]),latency)})
      ])
      signal.throwIfAborted()
      return {...input,webMode,query:related.length?{...query,related}:query}
    } finally { clearTimeout(handle); timer.abort() }
  }
  return {warm,rank,prepare,search}
}

export type TopicRequest={action:'relate';webMode:'off';excerpts:[string,string]}
export async function requestAssist(input:AssistInput|TopicRequest,signal:AbortSignal) {
  signal.throwIfAborted()
  return fetch('/api/assist',{method:'POST',signal,headers:{'Content-Type':'application/json'},
    body:JSON.stringify(input)})
}

export async function completedAnswer(response:Response):Promise<string> {
  const data=await response.json().catch(()=>null)
  if (!response.ok || typeof data?.answer!=='string' || !data.answer.trim())
    throw Error(data?.error || '没有收到完整回答，请重试。')
  return data.answer
}
