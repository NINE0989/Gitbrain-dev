import { useLayoutEffect, useRef, type ReactNode } from 'react'
import katex from 'katex'
import { formulas } from './markdown.ts'
import type { Scope } from './Manuscript.tsx'

function InlineMath({tex}:{tex:string}) {
  const ref=useRef<HTMLSpanElement>(null)
  useLayoutEffect(()=>{
    katex.render(tex,ref.current!,{throwOnError:false,trust:false,strict:'ignore',maxExpand:600,maxSize:30})
  },[tex])
  return <span className="quote-formula" ref={ref}/>
}

function inline(text:string) {
  const parts:ReactNode[]=[]
  let last=0
  for (const {index,tex,raw} of formulas(text)) {
    if (tex.length>6000) continue
    parts.push(text.slice(last,index),<InlineMath key={index} tex={tex}/>)
    last=index+raw.length
  }
  return <>{parts}{text.slice(last)}</>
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
