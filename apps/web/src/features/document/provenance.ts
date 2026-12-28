import {Extension,type Editor,type JSONContent} from '@tiptap/react'
import type {Node} from '@tiptap/pm/model'
import type {Transaction} from '@tiptap/pm/state'
import type {SourceRef} from '@gitbrain/runtime'
import {align,blocks} from '../convergence/blocks.ts'

// Keep one immutable copy of the materials per edit. Only the reference and
// paragraph-specific choices travel with the block through undo and reordering.
export type Materials=Record<string,SourceRef[]>
export type Trace={key:string;original:string;chosen:number[]}
export const Provenance=Extension.create({
  name:'paragraphSources',
  addGlobalAttributes() {
    return [{types:['paragraph','heading','blockquote','bulletList','orderedList','codeBlock','table'],
      attributes:{trace:{default:null,rendered:false,keepOnSplit:false,parseHTML:()=>null}}}]
  }
})

export function referenceSet(refs:SourceRef[],explicit:boolean|number[]=false) {
  const key=crypto.randomUUID()
  return {key,refs,explicit}
}
type SetInfo=ReturnType<typeof referenceSet>
function traceFor(node:Node,set:SetInfo,single:boolean):Trace {
  const text=node.textContent
  const chosen=set.refs.flatMap((ref,index)=>
    (single && (Array.isArray(set.explicit)?set.explicit.includes(index):set.explicit) || text.trim()===ref.text.trim())?[index]:[])
  return {key:set.key,original:text,chosen}
}

// Attribute only accepted, changed blocks. Disabled proposals and untouched
// paragraphs retain their previous provenance.
export function withSources(editor:Editor,body:JSONContent,set:SetInfo,before?:Node) {
  const next=blocks(editor.schema.nodeFromJSON(body))
  const changed=align(before?blocks(before):[],next)
    .flatMap(range=>next.slice(range.fromB,range.toB))
    .filter(({node})=>'trace' in node.attrs && node.textContent.trim())
  const content=[...(body.content??[])]
  for (const {node,index} of changed) {
    const item=content[index]!
    content[index]={...item,attrs:{...item.attrs,trace:traceFor(node,set,changed.length===1)}}
  }
  return {...body,content}
}

export function traceInsertion(tr:Transaction,set:SetInfo) {
  // Use the actual insertion mapping, including when two adjacent paragraphs
  // are identical and a text diff would identify the wrong occurrence.
  const touched=new Set<number>()
  tr.mapping.maps.forEach((map,index)=>{
    const remaining=tr.mapping.slice(index+1)
    map.forEach((_a,_b,start,end)=>{
      if (start===end) return
      tr.doc.nodesBetween(remaining.map(start,1),remaining.map(end,-1),(node,pos)=>{
        if ('trace' in node.attrs && node.textContent.trim()) touched.add(pos)
        return false
      })
    })
  })
  const targets=blocks(tr.doc).filter(({pos})=>touched.has(pos))
  for (const {pos,node} of targets) tr.setNodeAttribute(pos,'trace',traceFor(node,set,targets.length===1))
}

// Source-mode parsing drops non-Markdown attributes. Only transfer a reference
// when its block can be identified unambiguously.
export function keepSources(editor:Editor,body:JSONContent) {
  const old=blocks(editor.state.doc)
  if (!old.some(b=>b.node.attrs.trace)) return body
  const next=blocks(editor.schema.nodeFromJSON(body))
  const content=[...(body.content??[])]
  const key=(node:Node)=>node.type.name+'|'+node.textContent
  function unique(rows:ReturnType<typeof blocks>) {
    const found=new Map<string,number>()
    for (const {node,index} of rows) {
      const name=key(node)
      found.set(name,found.has(name)?-1:index)
    }
    return found
  }
  const from=unique(old),to=unique(next)
  const sameStructure=old.length===next.length && old.every((block,i)=>block.node.type===next[i]!.node.type)
  for (const {node,index} of old) {
    const trace=node.attrs.trace
    if (!trace) continue
    let dest=to.get(key(node))
    // A single edited block between stable neighbours can keep its old
    // excerpt for review, even though the current wording has changed.
    if (dest===undefined && sameStructure) {
      const sameNeighbour=(i:number)=>!old[i] || key(old[i]!.node)===key(next[i]!.node)
      if (sameNeighbour(index-1) && sameNeighbour(index+1) && !from.has(key(next[index]!.node))) dest=index
    }
    if (from.get(key(node))!==index || dest===undefined || dest<0) continue
    const item=content[dest]!
    content[dest]={...item,attrs:{...item.attrs,trace}}
  }
  return {...body,content}
}

export function usedMaterials(body:JSONContent,materials?:Materials) {
  if (!materials) return
  const result:Materials={}
  for(const item of body.content??[]) {
    const key=item.attrs?.trace?.key
    if(key && materials[key]) result[key]=materials[key]
  }
  return result
}
