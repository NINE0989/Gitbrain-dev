import type {JSONContent} from '@tiptap/react'
import {chunks} from '@gitbrain/retrieval'
import {topicVerdict,type TopicEntry,type TopicVerdict,type KnowledgePage,type ReadingRun} from '@gitbrain/runtime'
import {latestVersion} from '../../store.ts'
import {cleanTitle,draftKey,fromHead,loadDraft} from '../document/workspace.ts'
import {recent} from '../home/recent.ts'

export type IndexedTopic=TopicEntry & {digest:string;pages:KnowledgePage[]}
export type Link={state:'linked'|'dismissed';version:string;verdict?:TopicVerdict;positions?:Record<string,number>}
export const linkPrefix='gitbrain:topic-link:'
export function pair(a:IndexedTopic,b:IndexedTopic) {
  const sides=[a,b].sort((x,y)=>x.id.localeCompare(y.id))
  return {key:linkPrefix+sides.map(t=>t.id).join(':'),version:sides.map(t=>t.digest).join(':')}
}
export function readLink(a:IndexedTopic,b:IndexedTopic):Link|undefined {
  const {key,version}=pair(a,b)
  try {
    const value=JSON.parse(localStorage.getItem(key)??'null')
    if (value?.state==='linked') {
      if (value.version!==version) return {state:'linked',version:value.version}
      if (value.verdict) value.verdict=topicVerdict(JSON.stringify(value.verdict))
      return value
    }
    if (value?.state==='dismissed' && value.version===version) return value
  } catch {}
}

function readingPage(body:JSONContent) {
  let text='',first=true
  const runs:ReadingRun[]=[]
  function visit(node:JSONContent) {
    if (!['paragraph','heading','codeBlock'].includes(node.type??'')) {
      node.content?.forEach(visit)
      return
    }
    if (!first) text+='\n'
    first=false
    for (const child of node.content??[]) {
      if (child.type==='hardBreak') text+='\n'
      if (child.type!=='text' || !child.text) continue
      const start=text.length
      text+=child.text.replace(/data:[^\s)]+/gi,'')
      const marks=(child.marks??[]).map(mark=>mark.type).filter(name=>['bold','italic','strike','code','link'].includes(name))
      if (node.type==='codeBlock') marks.push('code')
      if (node.type==='heading') marks.push('heading')
      if (text.length>start) runs.push({start,end:text.length,marks})
    }
  }
  visit(body)
  return {text,runs}
}
async function readNode(id:string) {
  const head=await latestVersion(id)
  if (!head) return
  const draft=loadDraft(head,draftKey+(id==='demo'?'':':'+id))
  const live=draft.base===head.number?draft:fromHead(head)
  const title=cleanTitle(live.title.replace(/data:[^\s)]+/gi,''))
  // Read editor text only. No attachment URLs, hidden marks, prompts, past
  // revisions, branch answers or model instructions enter the topic index.
  const {text,runs}=readingPage(live.body)
  const body=text.trim()
  if (!body && title==='未命名文稿') return
  const header=Array.from(title).slice(0,59).join('')
  const passages=body?chunks(body).flatMap(part=>{
    const full=header+'\n'+part
    if (full.length<=500) return [full]
    // Preserve complete code points even for dense supplementary characters.
    const points=Array.from(part)
    return [header+'\n'+points.slice(0,190).join(''),header+'\n'+points.slice(170).join('')]
  }):[header]
  return {title,passages,text,runs}
}

const canvas='gitbrain:canvas:'
export async function readTopic(id:string,signal:AbortSignal,keys=Object.keys(localStorage)):Promise<IndexedTopic|undefined> {
  const prefix=canvas+id+':'
  const ids=new Set([id])
  for (const key of keys) if (key.startsWith(prefix)) {
    const node=key.slice(prefix.length)
    try {
      const row=JSON.parse(localStorage.getItem(key)!)
      if (row?.id!==node || row.deleted) ids.delete(node)
      else if (row.parent && /^[a-f0-9-]{36}$/.test(node)) ids.add(node)
    } catch { ids.delete(node) }
  }
  const pages:string[][]=[]
  const documents:KnowledgePage[]=[]
  let title=''
  for (const node of ids) {
    signal.throwIfAborted()
    const page=await readNode(node).catch(()=>undefined)
    if (!page) continue
    title ||= page.title
    documents.push({topic:id,node,title:page.title,text:page.text,runs:page.runs})
    pages.push(page.passages)
  }
  if (!pages.length) return
  // Give child nodes a chance in the limited semantic pass even for long roots.
  const passages=[...new Set([...pages.map(page=>page[0]!),...pages.flatMap(page=>page.slice(1))])]
  const bytes=new TextEncoder().encode(JSON.stringify([title,passages]))
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  return {id,title,passages,digest,pages:documents}
}
export async function library(signal:AbortSignal) {
  const entries:IndexedTopic[]=[]
  const keys=new Map<string,string[]>()
  for (const key of Object.keys(localStorage)) if (key.startsWith(canvas)) {
    const id=key.slice(canvas.length).split(':')[0]!
    const list=keys.get(id)??[]
    list.push(key)
    keys.set(id,list)
  }
  for (const row of recent()) if (row.time>0) {
    const entry=await readTopic(row.id,signal,keys.get(row.id)??[])
    if (entry) entries.push(entry)
  }
  return entries
}
