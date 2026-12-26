import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { formulas } from './markdown.ts'
import { renderFormula } from './renderFormula.ts'
import type { ReadingRun } from '@gitbrain/runtime'
import type { Scope } from './Manuscript.tsx'

function QuoteMath({tex,raw,block}:{tex:string;raw:string;block:boolean}) {
  const ref=useRef<HTMLSpanElement>(null)
  useLayoutEffect(()=>{
    renderFormula(ref.current!,tex,raw,block)
  },[tex,raw,block])
  return <span className={'quote-formula'+(block?' math-view math-block':'')} data-tex-source={raw} ref={ref}/>
}

function inline(text:string,display=false) {
  const parts:ReactNode[]=[]
  let last=0
  for (const {index,tex,raw,block} of formulas(text)) {
    if (!tex || tex.length>6000) continue
    parts.push(text.slice(last,index),<QuoteMath key={index} tex={tex} raw={raw} block={display && block}/>)
    last=index+raw.length
  }
  return <>{parts}{text.slice(last)}</>
}

// Render a slice of the editor's reading text with its original marks. No
// editable editor instances, link targets or HTML are needed in search results.
export function ReadingQuote({text,start=0,runs}:{text:string;start?:number;runs?:ReadingRun[]}) {
  if (!runs) return inline(text,true)
  const parts:ReactNode[]=[]
  let offset=0
  for (const run of runs) {
    if (run.end<=start) continue
    if (run.start>=start+text.length) break
    const from=Math.max(0,run.start-start),to=Math.min(text.length,run.end-start)
    const value=text.slice(from,to)
    const marked=(name:string)=>run.marks.includes(name)
    let content=marked('code')?<code>{value}</code>:inline(value,true)
    if (marked('bold') || marked('heading')) content=<strong>{content}</strong>
    if (marked('italic')) content=<em>{content}</em>
    if (marked('strike')) content=<s>{content}</s>
    if (marked('link')) content=<u>{content}</u>
    parts.push(text.slice(offset,from),<span key={run.start}>{content}</span>)
    offset=to
  }
  return <>{parts}{text.slice(offset)}</>
}

// Retain the actual marks in the selected slice. Do not reparse literal code
// or treat arbitrary characters in a plain-text quote as Markdown.
export function QuotePreview({text,scope}:{text:string;scope?:Scope}) {
  if (!scope) return inline(text)
  const parts:ReactNode[]=[]
  const {from,to,snapshot}=scope
  const end=Math.min(to,from+512)
  snapshot.nodesBetween(from,end,(node,pos,parent)=>{
    if (node.isTextblock && parts.length) parts.push(' ')
    if (node.type.name==='hardBreak') parts.push(' ')
    if (!node.isText) return
    const value=node.text!.slice(Math.max(0,from-pos),end-pos)
    const marked=(name:string)=>node.marks.some(m=>m.type.name===name)
    let content=marked('code') || parent?.type.spec.code ? <code>{value}</code> : inline(value)
    if (marked('bold')) content=<strong>{content}</strong>
    if (marked('italic')) content=<em>{content}</em>
    parts.push(<span key={pos}>{content}</span>)
  })
  return <>{parts}{end<to?'…':''}</>
}
