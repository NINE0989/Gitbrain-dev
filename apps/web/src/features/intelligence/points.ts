import {commonPhrase,resolvePoint,samePoint,segmentPoint,segments,topicMatches,
  semanticTopics,topicVerdict,overlaps,type KnowledgePage,type KnowledgePoint,type TopicVerdict,
  type PointMatch,type Segment} from '@gitbrain/runtime'
import {readLink,readTopic,type IndexedTopic} from './topics.ts'
import {topicEncoder} from './client.ts'

export type Connection=PointMatch & {id:string;verdict?:TopicVerdict}
export type Hint=PointMatch & {id?:string;verdict?:TopicVerdict}
export const pointPrefix='gitbrain:knowledge:1:'
export const pointChange='gitbrain:knowledge-change'
export const textChange='gitbrain:knowledge-text'
export const pointView='gitbrain:knowledge-view'
export const requestPoint='gitbrain:knowledge-request'
export const notify=()=>window.dispatchEvent(new Event(pointChange))
export type PointRequest={source:KnowledgePoint;matches?:Hint[];rect?:DOMRect}
export function explore(detail:PointRequest) {
  window.dispatchEvent(new CustomEvent(requestPoint,{detail}))
}
export function refresh(points:Hint[]) {
  window.dispatchEvent(new CustomEvent(pointView,{detail:points}))
}
const check=(p:KnowledgePoint)=>p && /^(?:demo|[a-f0-9-]{36})$/.test(p.topic) &&
  /^(?:demo|[a-f0-9-]{36})$/.test(p.node) && typeof p.quote==='string' && p.quote.length>0 &&
  p.quote.length<=500 && typeof p.before==='string' && typeof p.after==='string'
export function connections() {
  const list:Connection[]=[]
  for(const key of Object.keys(localStorage)) if(key.startsWith(pointPrefix)) try {
    const row=JSON.parse(localStorage.getItem(key)!)
    if (typeof row?.id!=='string' || pointPrefix+row.id!==key || !check(row.from) || !check(row.to)) continue
    if(!['引用','共同词','语义相近','手动','模型判断'].includes(row.via)) continue
    if (row.verdict) row.verdict=topicVerdict(JSON.stringify(row.verdict))
    list.push(row)
  } catch { /* Skip damaged entries without losing other links. */ }
  return list
}
export async function verifyPoints(match:PointMatch,signal:AbortSignal) {
  const {from,to}=match
  const topics=[...new Set([from.topic,to.topic])]
  const docs=await Promise.all(topics.map(id=>readTopic(id,signal)))
  signal.throwIfAborted()
  const pages=docs.flatMap(d=>d?.pages??[])
  const a=resolvePoint(from,pages),b=resolvePoint(to,pages)
  if(!a || !b) throw Error('原文已变动，重新选取后再试。')
  if(overlaps(a,b)) throw Error('请选择两个不同的知识点。')
  return pages
}
export async function connect(match:PointMatch,signal:AbortSignal,verdict?:TopicVerdict) {
  const pages=await verifyPoints(match,signal)
  signal.throwIfAborted()
  const existing=connections().find(c=>{
    const same=(p:KnowledgePoint,q:KnowledgePoint)=>p.node===q.node && p.quote===q.quote &&
      resolvePoint(p,pages)?.start===resolvePoint(q,pages)?.start
    return (same(c.from,match.from)&&same(c.to,match.to)) || (same(c.from,match.to)&&same(c.to,match.from))
  })
  if (existing && !verdict) return existing
  const row:Connection={id:existing?.id??crypto.randomUUID(),from:match.from,to:match.to,
    via:verdict?'模型判断':match.via,verdict}
  localStorage.setItem(pointPrefix+row.id,JSON.stringify(row))
  notify()
  return row
}
export function unlink(id:string) {
  localStorage.removeItem(pointPrefix+id)
  notify()
}
export function confirmed(base:IndexedTopic,entries:IndexedTopic[]) {
  const pages=entries.flatMap(t=>t.pages)
  return connections().flatMap<Hint>(link=>{
    if(!resolvePoint(link.from,pages) || !resolvePoint(link.to,pages)) return []
    const result:Hint[]=[]
    if(link.from.topic===base.id) result.push(link)
    if(link.to.topic===base.id) result.push({...link,from:link.to,to:link.from})
    return result
  })
}

// Read-only, idle-time discovery. Restrict automatic hints to strong matches.
// A selected phrase can still search the rest of the library explicitly.
export async function discover(base:IndexedTopic,entries:IndexedTopic[],signal:AbortSignal,publish:(rows:Hint[])=>void) {
  const found=confirmed(base,entries)
  const others=entries.filter(t=>t.id!==base.id && t.digest!==base.digest && readLink(base,t)?.state!=='dismissed')
  const byTopic=new Map<string,Segment[]>()
  const docs=[base,...others].map(t=>{
    const rows=t.pages.flatMap(segments).filter(s=>s.text.length>=2)
    byTopic.set(t.id,rows)
    return {id:t.id,title:t.title,passages:rows.map(s=>s.text)}
  }).filter(t=>t.passages.length)
  const origin=docs.find(t=>t.id===base.id)
  if(!origin || docs.length<2) {publish(found);return}
  const matches=topicMatches(origin,docs)
  function apply(rows:typeof matches) {
    const hints:Hint[]=[]
    for(const match of rows) {
      if(hints.length>=5 || !match.score) break
      const [a,b]=match.excerpts
      let left=byTopic.get(base.id)?.find(s=>s.text===a)
      let right=byTopic.get(match.topic.id)?.find(s=>s.text===b)
      if(!left || !right) continue
      const explicit=a.includes('[['+match.topic.title+']]')
      let word=commonPhrase(a,b)
      // A wiki reference identifies a document only. Do not attach it to an
      // arbitrary opening paragraph when no corresponding passage is found.
      if(match.reference) {
        for(const s of byTopic.get(explicit?match.topic.id:base.id)??[]) {
          const phrase=commonPhrase(explicit?a:b,s.text)
          if(phrase.length<=word.length) continue
          word=phrase
          if(explicit) right=s
          else left=s
        }
      }
      if(word.length<3 && !(match.semantic && match.score>=.75)) continue
      const from=segmentPoint(left,explicit?match.topic.title:word)
      const to=segmentPoint(right,b.includes('[['+base.title+']]')?base.title:word)
      const start=resolvePoint(from,[left.page])
      if(!start || !resolvePoint(to,[right.page]) || [...found,...hints].some(h=>{
        const existing=resolvePoint(h.from,[left!.page])
        return (samePoint(h.from,from) || (existing && overlaps(start,existing))) && h.to.topic===to.topic
      })) continue
      hints.push({from,to,via:match.reference?'引用':match.semantic?'语义相近':'共同词'})
    }
    publish([...found,...hints])
  }
  apply(matches)
  const model=topicEncoder()
  if(model && matches.length) apply(await semanticTopics(origin,matches,model,signal))
}

// A one-shot destination survives the existing unsaved-changes guard without
// putting document text, selections or local node ids in URLs.
let destination:{point:KnowledgePoint;expires:number}|undefined
export function jump(point:KnowledgePoint) {
  destination={point,expires:Date.now()+30000}
  if(location.hash!=='#'+point.topic) location.hash=point.topic
  else window.dispatchEvent(new Event('gitbrain:jump-point'))
}
export function pendingPoint(topic:string) {
  if(destination && destination.point.topic===topic && destination.expires>Date.now()) return destination.point
}
export function cancelJump(){ destination=undefined }
