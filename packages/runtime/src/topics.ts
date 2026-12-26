import type {EmbeddingPort} from '@gitbrain/core/v1'
import {cosine, terms} from '@gitbrain/retrieval'

export type TopicEntry={id:string;title:string;passages:string[]}
export type TopicMatch={
  topic:TopicEntry; excerpts:[string,string]; score:number
  shared:string[]; reference:boolean; semantic:boolean
}
export type TopicVerdict={relation:string;reason:string}
export const topicRelations=['相互补充','前置知识','概念解释','实际应用','举例说明','反例','条件差异','观点冲突','无关']
export function topicVerdict(answer:string):TopicVerdict {
  try {
    const {relation,reason}=JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,''))
    if (topicRelations.includes(relation) && typeof reason==='string' && reason.trim() && reason.length<=200)
      return {relation,reason:reason.trim()}
  } catch {}
  throw Error('模型没有返回有效的关联判断，可重试或自行确认。')
}

const ignore=new Set(['未命名','文稿','话题','问题','思考','内容','学习','介绍','部分','总结','分析','相关','需要','使用','通过','对于','以及','关于','进行'])
const tokens=(text:string)=>[...terms(text.replace(/^未命名文稿\n?/,''))].filter(t=>t.length>1 && !ignore.has(t) && !/^\d+$/.test(t))
const distinct=(words:string[])=>words.sort((a,b)=>b.length-a.length)
  .filter((word,i,all)=>!all.slice(0,i).some(haystack=>haystack.includes(word))).slice(0,4)

// Index the selected topic once. Only compare passages sharing a term or an
// explicit wiki link. Keep one pair of source excerpts per other topic.
export function topicMatches(base:TopicEntry,entries:TopicEntry[]):TopicMatch[] {
  const postings=new Map<string,number[]>()
  base.passages.forEach((text,i)=>{
    for (const word of tokens(text)) {
      const rows=postings.get(word)??[]
      rows.push(i)
      postings.set(word,rows)
    }
  })
  return entries.filter(row=>row.id!==base.id).map(topic=>{
    const from=base.passages.find(p=>p.includes('[['+topic.title+']]'))
    const to=topic.passages.find(p=>p.includes('[['+base.title+']]'))
    const reference=!!(from||to)
    const best:TopicMatch={topic,reference,score:reference?10:0,semantic:false,shared:[],
      excerpts:[from??base.passages[0]!,to??topic.passages[0]!]}
    if (reference) return best
    for (const text of topic.passages) {
      const hits=new Map<number,string[]>()
      for (const word of tokens(text)) for (const row of postings.get(word)??[]) {
        const words=hits.get(row)??[]
        words.push(word)
        hits.set(row,words)
      }
      for (const [i,words] of hits) {
        const shared=distinct(words)
        const score=shared.reduce((n,w)=>n+Math.min(5,w.length),0)
        // Two-character concepts such as 方差 can be significant on their own
        // when a title names the concept, but noisy in arbitrary body text.
        const named=score===2 && [base.title,topic.title].some(t=>t.toLowerCase().includes(shared[0]!))
        if ((!named && score<3) || score/5<=best.score) continue
        best.score=score/5
        best.shared=shared
        best.excerpts=[base.passages[i]!,text]
      }
    }
    return best
  }).sort((a,b)=>b.score-a.score)
}

// Use symmetric document vectors for a symmetric link. Bound cold starts
// independently from lexical recall, which still covers the entire library.
export async function semanticTopics(base:TopicEntry,rows:TopicMatch[],model:EmbeddingPort,signal:AbortSignal) {
  const sample=(entry:TopicEntry)=>entry.passages.slice(0,4)
  const embed=(entry:TopicEntry)=>model.embed(sample(entry),{purpose:'document',signal})
  const focus=await embed(base)
  const ranked=[...rows]
  for (const [i,row] of rows.slice(0,64).entries()) {
    signal.throwIfAborted()
    if (row.reference) continue
    const vectors=await embed(row.topic)
    let similarity=0, left=0, right=0
    focus.forEach((a,j)=>vectors.forEach((b,k)=>{
      const sim=cosine(a,b)
      if (sim>similarity) { similarity=sim; left=j; right=k }
    }))
    if (similarity<0.68) continue
    const excerpts:[string,string]=[base.passages[left]!,row.topic.passages[right]!]
    const samePair=excerpts.every((t,j)=>t===row.excerpts[j])
    if (row.score && !samePair) continue
    ranked[i]={...row,semantic:true,shared:samePair?row.shared:[],
      score:similarity+(samePair?row.score:0),excerpts}
  }
  signal.throwIfAborted()
  return ranked.sort((a,b)=>b.score-a.score)
}
