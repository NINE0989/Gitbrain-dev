// Rank current paragraphs only. Semantic matches can lift distant passages without displacing neighbours.
export type Passage = { text: string; heading?: number; links?:string[] }
export type Selection = { first: number; last: number; prefix: string; suffix: string }
export type ContextItem = { id: string; label: string; text: string }
export type Query = {
  title: string; question: string; focus: string; passages: Passage[]
  related?: number[]; selection?: Selection; directions: string[]
}
const words = new Intl.Segmenter('zh', {granularity:'word'})
const common = new Set(['什么','如何','一个','这个','这些','可以','继续','解释','一下','为什么','我们','the','and','this','with'])
export function terms(text: string) {
  const normalized = text.normalize('NFKC').toLowerCase()
  const out = new Set<string>()
  for (const word of words.segment(normalized)) {
    if (word.isWordLike && !common.has(word.segment) && (word.segment.length > 1 || /[a-z0-9]/.test(word.segment))) out.add(word.segment)
  }
  for (const m of normalized.matchAll(/(?=(\p{Script=Han}{2}))/gu)) if (!common.has(m[1]!)) out.add(m[1]!)
  return out
}

export function arrange(query: Query, budget = 7600): ContextItem[] {
  const {title, question, focus, selection, directions, passages} = query
  const rows: ContextItem[] = []
  const seen = new Set<string>()
  const add = (id: string, label: string, value: string, limit: number, tail = false) => {
    const text = value.trim()
    if (!text || seen.has(text) || budget < 12) return
    const chars = Array.from(text)
    const max = Math.min(budget, limit)
    const excerpt = chars.length <= max ? text : tail ? '…' + chars.slice(1-max).join('') : chars.slice(0,max-1).join('') + '…'
    seen.add(text)
    budget -= Array.from(excerpt).length
    rows.push({id, label, text: excerpt})
  }
  add('title','文稿标题',title,240)
  const first = selection?.first ?? passages.length
  const last = selection?.last ?? first
  const path: number[] = []
  for (let i=0;i<first;i++) {
    const level = passages[i]!.heading
    if (!level) continue
    while (path.length && passages[path.at(-1)!]!.heading! >= level) path.pop()
    path.push(i)
  }
  for (const i of path) add('h'+i,'所属章节',passages[i]!.text,160)
  if (selection) {
    add('left','选区前文',selection.prefix,850,true)
    add('right','选区后文',selection.suffix,850)
  }
  const previous = directions.slice(-3)
  previous.forEach((q,i) => add('q'+(directions.length-previous.length+i),'先前要求',q,420))
  const prompt = terms(question.slice(-1800))
  const local = terms(focus.slice(0,1200) + ' ' + previous.slice(-1).join('').slice(-400))
  const freq = new Map<string, number>()
  const relevant = new Set([...prompt,...local])
  const matches = passages.map(p => {
    const set = [...terms(p.text)].filter(t => relevant.has(t))
    for (const t of set) freq.set(t,(freq.get(t) || 0)+1)
    return set
  })
  // A heading can recover a section even when the user repeats only its name.
  // Give that fallback to one paragraph, never the entire section.
  const adjacent = new Set<number>()
  const surround = (from:number,step:number,count:number)=>{
    for (let i=from; i>=0 && i<passages.length && count; i+=step) {
      if (passages[i]!.heading || !passages[i]!.text.trim()) continue
      adjacent.add(i)
      count--
    }
  }
  surround(first-1,-1,selection ? 1 : 2)
  if (selection) surround(last+1,1,1)
  let heading = '', sectionStart = false
  const ranked = passages.map(({text,heading:level}, i) => {
    if (level) { heading = text; sectionStart=true }
    const distance = i < first ? first-i : i-last
    const near = adjacent.has(i)
    const hits = matches[i]!
    let score = hits.reduce((sum,t) => sum + (prompt.has(t) ? 3 : 1) *
      Math.log(1 + passages.length / freq.get(t)!),0)
    if (near) score += 7
    const rank = query.related?.indexOf(i) ?? -1
    if (rank >= 0 && rank < 3) score += 7 - rank
    if (!level && text.trim()) {
      if ((sectionStart || hits.length) && heading && [...prompt].some(t => heading.toLowerCase().includes(t))) score += 3
      sectionStart=false
    }
    if (distance <= 0 || level || !text.trim()) score = -1
    return { i, text, score, near, heading }
  }).filter(r => r.score > 0)
  // Select by score, then put evidence back into reading order.
  const chosen = ranked.sort((a,b) => Number(b.near)-Number(a.near) || b.score-a.score || a.i-b.i).slice(0,6)
  const fixed = rows.length
  for (const {i,text,near,heading} of chosen) {
    const reason = near ? selection ? '相邻段落' : '最近正文' : '关联段落'
    const label = reason + ' · 第 ' + (i+1) + ' 段'
    // Center a long remote passage on the actual search hit.
    let excerpt = text
    if (!near && text.length>850) {
      const match = matches[i]!.filter(t=>prompt.has(t)).sort((a,b)=>freq.get(a)!-freq.get(b)! || b.length-a.length)[0]
      const offset = match ? text.toLowerCase().indexOf(match) : -1
      if (offset>400) excerpt = '…' + text.slice(offset-320)
    }
    add('p'+i,label, heading && !path.some(p => passages[p]?.text === heading)
      ? heading.slice(0,120)+'\n'+excerpt : excerpt, 900, near && i<first)
  }
  rows.push(...rows.splice(fixed).sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1))))
  // Preserve URLs attached to selected or ranked text. Unrelated sections and
  // links removed from the live editor must not re-enter a follow-up.
  const included=new Set(rows.filter(r=>r.id.startsWith('p')).map(r=>Number(r.id.slice(1))))
  let room=Math.min(2600,budget), count=0
  for (const i of new Set([...(selection?Array.from({length:last-first+1},(_,n)=>n+first):[]),...included])) {
    for (const href of passages[i]?.links??[]) {
      if (count>=6 || room<12) return rows
      if (href.length>room || seen.has(href) || !URL.canParse(href)) continue
      const url=new URL(href)
      if (!['https:','http:'].includes(url.protocol) || url.username || url.password || url.href.length>room) continue
      add('ref'+count++,'第 '+(i+1)+' 段链接',url.href,room)
      room-=url.href.length
    }
  }
  return rows
}
