import {terms} from '@gitbrain/retrieval'
import {formulas} from './formulas.ts'

// Offsets follow reading text, without Markdown tokens, URLs or editor attributes.
export type ReadingRun={start:number;end:number;marks:string[]}
export type KnowledgePage={topic:string;node:string;title:string;text:string;runs?:ReadingRun[]}
export type KnowledgePoint={topic:string;node:string;quote:string;before:string;after:string}
export type ResolvedPoint={page:KnowledgePage;start:number;end:number}
export type PointMatch={from:KnowledgePoint;to:KnowledgePoint;via:'引用'|'共同词'|'语义相近'|'手动'|'模型判断'}

// Coordinates belong to the plain reading text. Editor positions and markup
// must never be persisted as though they survived re-parsing Markdown.
export function pointAt(page:KnowledgePage,start:number,end:number):KnowledgePoint {
  const {topic,node,text}=page
  const raw=text.slice(start,end)
  const quote=raw.trim()
  if (!quote || quote.length>500 || start<0 || end>text.length) throw Error('请选取一小段正文（最多 500 个字符）。')
  start+=raw.length-raw.trimStart().length
  end=start+quote.length
  return {topic,node,quote,before:text.slice(Math.max(0,start-32),start),after:text.slice(end,end+32)}
}
export function resolvePoint(point:KnowledgePoint,pages:KnowledgePage[]):ResolvedPoint|undefined {
  const page=pages.find(p=>p.node===point.node && p.topic===point.topic)
  if (!page || !point.quote) return
  const {text}=page
  let best:ResolvedPoint|undefined, score=-1,context=false
  for(let start=text.indexOf(point.quote);start!==-1;start=text.indexOf(point.quote,start+1)){
    const end=start+point.quote.length
    let left=0,right=0
    while(left<point.before.length && point.before.at(-left-1)===text[start-left-1]) left++
    while(right<point.after.length && point.after[right]===text[end+right]) right++
    const rank=left+right
    if(rank===score) best=undefined
    if(rank>score) {
      score=rank
      best={page,start,end}
      context=(left>0 && left>=Math.min(4,point.before.length)) ||
        (right>0 && right>=Math.min(4,point.after.length))
    }
  }
  // If the only text that remains is another occurrence of a common word,
  // require at least one of its neighbours to agree with the saved context.
  if(!context && point.quote.length<8 && (point.before||point.after)) return
  return best
}
export function samePoint(a:KnowledgePoint,b:KnowledgePoint) {
  return a.node===b.node && a.topic===b.topic && a.quote===b.quote && a.before===b.before && a.after===b.after
}
export function overlaps(a:ResolvedPoint,b:ResolvedPoint) {
  return a.page.node===b.page.node && a.start<b.end && b.start<a.end
}
export type Segment={page:KnowledgePage;start:number;text:string}
function mathSpans(page:KnowledgePage) {
  const runs=page.runs??[{start:0,end:page.text.length,marks:[] as string[]}]
  return runs.flatMap(({start,end,marks})=>marks.includes('code')?[]:
    formulas(page.text.slice(start,end)).map(({index,raw})=>({start:start+index,end:start+index+raw.length})))
}

export function segments(page:KnowledgePage) {
  const rows:Segment[]=[]
  const {text}=page
  const spans=mathSpans(page)
  let next=0
  // Break at real paragraph boundaries. A display equation may contain
  // newlines, and an inline equation may cross the usual 320-character cut.
  for(let start=0;start<text.length;) {
    while (next<spans.length && spans[next]!.end<=start) next++
    let end=Math.min(text.length,start+320)
    const newline=text.slice(start,end).indexOf('\n')
    if (newline>=0) end=start+newline
    else if (end<text.length) {
      const stop=start+text.slice(start,end).lastIndexOf('。')
      if (stop>start+100) end=stop+1
      if (/[\uD800-\uDBFF]/.test(text[end-1]!)) end--
    }
    while (next<spans.length && spans[next]!.end<=end) next++
    const span=spans[next]
    if (span && span.start<end) {
      if (span.end-start<=500) end=span.end
      else if (span.start>start) end=span.start
      // An individual formula longer than the point limit cannot be linked.
      else {start=span.end;continue}
    }
    const raw=text.slice(start,end)
    if (raw.trim()) rows.push({page,start:start+raw.length-raw.trimStart().length,text:raw.trim()})
    start=end+(text[end]==='\n'?1:0)
  }
  return rows
}
export function segmentPoint(s:Segment,keyword?:string) {
  const offset=keyword?s.text.toLowerCase().indexOf(keyword.toLowerCase()):-1
  if (keyword && offset>=0) {
    let start=s.start+offset,end=start+keyword.length
    for(const span of mathSpans(s.page)) {
      if (span.start<start && span.end>start) start=span.start
      if (span.start<end && span.end>end) end=span.end
    }
    return pointAt(s.page,start,end)
  }
  return pointAt(s.page,s.start,s.start+s.text.length)
}

const common=new Set(['需要','方法','问题','学习','分析','使用','对于','通过','进行','我们','内容','不同','一个','因为','所以','结果','相关'])
// Prefer an exact title or an uninterrupted phrase to independent bigrams.
export function commonPhrase(a:string,b:string) {
  const second=b.toLowerCase()
  let best=''
  for(const word of terms(a)) {
    if(word.length<2 || common.has(word) || !second.includes(word) || !/[a-z\p{Script=Han}]/iu.test(word)) continue
    const first=a.toLowerCase(),i=first.indexOf(word),j=second.indexOf(word)
    if(i<0) continue
    let n=word.length
    while(n<22 && i+n<a.length && first[i+n]===second[j+n] && /[\p{Script=Han}a-z0-9]/iu.test(first[i+n]!)) n++
    if(n>best.length) best=a.slice(i,i+n)
  }
  return best
}
