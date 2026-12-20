import type { EmbeddingPort, Fragment, Hit, RetrievalPort, Vector } from '@gitbrain/core/v1'
import { terms } from './relevance.ts'

export * from './relevance.ts'

// Chunks are for ranking only. Return the original paragraph, including complete
// Markdown and formula delimiters, to the host for display and context assembly.
export function chunks(text:string) {
  const points = Array.from(text)
  const result:string[] = []
  for (let i=0; i<points.length; i+=320) {
    result.push(points.slice(i,i+360).join(''))
    if (i+360>=points.length) break
  }
  return result
}

export function cosine(a:Vector,b:Vector) {
  if (a.length !== b.length) return 0
  let dot=0, left=0, right=0
  for(let i=0;i<a.length;i++) {
    dot+=a[i]!*b[i]!
    left+=a[i]!**2
    right+=b[i]!**2
  }
  return dot / Math.sqrt(left*right) || 0
}

function lexical(query:string,fragments:readonly Fragment[]) {
  const words=terms(query)
  const needle=query.trim().toLowerCase()
  return fragments.filter(row=>row.text.trim()).map(row=>{
    const tokens=terms(row.text)
    let hits=0
    for(const token of words) if(tokens.has(token)) hits++
    const exact=row.text.toLowerCase().includes(needle)
    const keyword=exact ? 1 : hits / Math.max(words.size,1)
    return {row,keyword,similarity:0}
  }).sort((a,b)=>b.keyword-a.keyword)
}

export function hybrid(model?:EmbeddingPort):RetrievalPort {
  return {async retrieve(query,fragments,{limit=6,signal}={}) {
    signal?.throwIfAborted()
    if (!query.trim() || !fragments.length || limit<1) return []
    const ranked=lexical(query,fragments)
    if (model) try {
      const [vector]=await model.embed([query],{purpose:'query',signal})
      // Limit cold starts on very large boards. Keyword search covers all fragments.
      for(const candidate of ranked.slice(0,128)) {
        const parts=chunks(candidate.row.text)
        const embeddings=await model.embed(parts.slice(0,8),{purpose:'document',signal})
        candidate.similarity=Math.max(...embeddings.map(x=>cosine(vector!,x)))
      }
    } catch { signal?.throwIfAborted() }
    signal?.throwIfAborted()
    return ranked.flatMap(({row,keyword,similarity}):Hit[]=>{
      const semantic=similarity>=0.55 ? (similarity-0.5)*2 : 0
      if (!keyword && !semantic) return []
      return [{...row,score:keyword*0.5+semantic*0.5,via:semantic ? keyword?'both':'semantic' : 'keyword'}]
    }).sort((a,b)=>b.score-a.score).slice(0,limit)
  }}
}
