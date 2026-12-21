import type { Editor, JSONContent } from '@tiptap/react'

// Protect delimiters and TeX operators before Markdown consumes escapes, underscores
// or brackets. The editor stores original, editable text, never KaTeX-generated DOM.
const math = /(?<!\\)(?:\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([^\n]+?\\\)|\$(?![\s$])(?:\\.|[^$\n\\])+?(?<!\s)\$(?!\d))/g
const codeOrMath = new RegExp('^(?: {0,3})(`{3,}|~{3,})[^\\n]*\\n[\\s\\S]*?(?:^ {0,3}\\1[ \\t]*$|(?![\\s\\S]))|(`+)[^\\n]*?\\2|' + math.source, 'gm')

export function formulas(text:string) {
  const found = [...text.matchAll(math)].map(match=>{
    const raw=match[0]
    const inline=raw.startsWith('$') && !raw.startsWith('$$')
    const n=inline ? 1 : 2
    return {index:match.index,raw,tex:raw.slice(n,-n).trim(),block:raw.startsWith('$$') || raw.startsWith('\\[')}
  })
  if (found.length) return found
  // Older drafts lost the backslashes around \[...\] and \(...\).
  // Recover unambiguous mathematical runs for display, without rewriting the draft.
  const block = /^\[\s*\n([\s\S]+?)\n\s*\]$/.exec(text.trim())
  if (block && /\\[a-z]+|[=_^]/i.test(block[1]!))
    return [{index:0,raw:text,tex:block[1]!.trim(),block:true}]
  if (/^[a-zA-Z][^一-鿿\n]*=\s*.*\\(?:prod|sum|frac|int)(?![a-zA-Z])/.test(text))
    return [{index:0,raw:text,tex:text,block:true}]
  return [...text.matchAll(/\(([^()\n]*\\(?:phi|epsilon|alpha|beta|theta|dots|sigma|mu|lambda|pi|frac|sqrt)(?![a-zA-Z])[^()\n]*)\)/g)]
    .map(m=>({index:m.index,raw:m[0],tex:m[1]!,block:false}))
}

function mapText(node:JSONContent, change:(text:string)=>string):JSONContent {
  if (node.type==='codeBlock' || node.marks?.some(m=>m.type==='code')) return node
  if (node.text) return {...node,text:change(node.text)}
  return node.content ? {...node,content:node.content.map(n=>mapText(n,change))} : node
}

function protector(input:string) {
  let prefix='\uE000'
  while (input.includes(prefix)) prefix+='\uE000'
  const values:string[]=[]
  const pattern=new RegExp(prefix+'(\\d+)\uE001','g')
  return {
    hide:(value:string)=>prefix+(values.push(value)-1)+'\uE001',
    show:(text:string)=>text.replace(pattern,(original,n)=>values[Number(n)] ?? original)
  }
}

// Fix only consecutive numeric items in model output. Leave dates, decimals,
// headings, source-mode input and indented or fenced code alone.
function lists(value:string) {
  const lines=value.split('\n')
  const items=lines.map(line=>/^( {0,3})([1-9]\d{0,2})[.．、][ \t]*(?=[^\s\d.])/.exec(line))
  return lines.map((line,i)=>{
    const m=items[i]
    if (!m) return line
    const consecutive=[-1,1].some(d=>{
      let j=i+d
      if (lines[j]==='') j+=d
      const other=items[j]
      return other && other[1]===m[1] && Number(other[2])===Number(m[2])+d
    })
    return consecutive ? m[1]+m[2]!+'. '+line.slice(m[0].length) : line
  }).join('\n')
}

// Punctuation at both ends of a CJK phrase can prevent Markdown's emphasis
// delimiters from opening/closing. Pad inside the delimiters during parsing only.
export const quotedBold = /(?<![\\*])\*\*([“‘「『《【（][^*\n]+?[”’」』》】）])\*\*(?!\*)/g

// Some models put a blank paragraph between every row. Only join pipe
// rows after seeing a matching GFM delimiter. Code and math are masked here.
function compactTables(input:string) {
  const lines=input.split('\n')
  const row=(s:string)=>/^ {0,3}\|.*\|\s*$/.test(s)
  const separator=(s:string)=>/^ {0,3}\|(?:[ \t]*:?-+:?[ \t]*\|)+\s*$/.test(s)
  const width=(s:string)=>s.match(/(?<!\\)\|/g)?.length
  const next=(i:number)=>{while(i<lines.length && !lines[i]!.trim()) i++; return i}
  const result:string[]=[]
  for (let i=0;i<lines.length;i++) {
    const header=lines[i]!
    result.push(header)
    if (!row(header)) continue
    const j=next(i+1)
    const columns=width(header)
    if (!separator(lines[j] ?? '') || width(lines[j]!)!==columns) continue
    result.push(lines[j]!)
    i=j
    for (;;) {
      const k=next(i+1), line=lines[k] ?? ''
      if (!row(line) || width(line)!==columns || separator(lines[next(k+1)] ?? '')) break
      result.push(line)
      i=k
    }
  }
  return result.join('\n')
}

export function parseMarkdown(editor:Pick<Editor,'markdown'>, value:string, generated=false) {
  const mathTokens=protector(value)
  const codeTokens=protector(value+'\uE000')
  let input=value.replace(/\r\n?/g,'\n').replace(codeOrMath,(raw,fence,code)=>fence || code ? codeTokens.hide(raw) : mathTokens.hide(raw))
  if (input.includes('|')) input=compactTables(input)
  if (generated) input=lists(input)
  input=input.replace(quotedBold,(_,phrase)=>'**'+mathTokens.hide('')+phrase+mathTokens.hide('')+'**')
  const safe=codeTokens.show(input.replace(/<(?=[a-zA-Z!/?])/g,'&lt;'))
  return mapText(editor.markdown!.parse(safe),mathTokens.show)
}

export function markdownOf(editor:Editor,doc:JSONContent=editor.getJSON()) {
  const tokens=protector(JSON.stringify(doc))
  const encoded=mapText(doc,text=>{
    for (const {index,raw,block,tex} of formulas(text).reverse()) {
      const legacy=!raw.startsWith('$') && !raw.startsWith('\\')
      const source=legacy ? (block ? '$$\n'+tex+'\n$$' : '$'+tex+'$') : raw
      text=text.slice(0,index)+tokens.hide(source)+text.slice(index+raw.length)
    }
    return text
  })
  return tokens.show(editor.markdown!.serialize(encoded))
}

// Old editors stored unsupported tables as a run of literal paragraphs.
// Upgrade only unformatted pipe paragraphs, leaving old revisions untouched.
export function recoverTables(editor:Editor) {
  const {doc,tr}=editor.state
  let start=0, rows:string[]=[]
  function flush(end:number) {
    if (rows.length) {
      const parsed=parseMarkdown(editor,rows.join('\n')).content
      if (parsed?.length===1 && parsed[0]?.type==='table')
        tr.replaceWith(tr.mapping.map(start),tr.mapping.map(end),editor.schema.nodeFromJSON(parsed[0]))
    }
    rows=[]
  }
  doc.forEach((node,pos)=>{
    if (node.type.name==='paragraph' && node.childCount===1 && node.firstChild?.isText &&
        !node.firstChild.marks.length && /^ {0,3}\|.*\|\s*$/s.test(node.textContent)) {
      if (!rows.length) start=pos
      rows.push(node.textContent)
    } else flush(pos)
  })
  flush(doc.content.size)
  if (tr.docChanged) editor.view.dispatch(tr)
}

/** Short summaries must not split a TeX expression or its closing delimiter. */
export function excerptTitle(text:string,limit=42) {
  const cut=Array.from(text.split('\n')[0]!).slice(0,limit).join('').length
  const formula=formulas(text).find(f=>f.index<=cut && cut<f.index+f.raw.length)
  const end=formula ? formula.index+formula.raw.length : cut
  return text.slice(0,end).replace(/\s*\n\s*/g,' ')
}
