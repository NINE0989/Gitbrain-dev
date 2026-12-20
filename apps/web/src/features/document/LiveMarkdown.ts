import { Extension, getMarkRange } from '@tiptap/react'
import { registerFormula } from './mathSelection.ts'
import { Plugin, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { formulas, quotedBold } from './markdown.ts'

const delimiters:Record<string,string>={bold:'**',italic:'*',strike:'~~',code:'`',link:'['}

function decorate(state:EditorState, focused:boolean) {
  const {doc,selection}=state
  const cursor=selection.empty && focused ? selection.$head : undefined
  const decorations:Decoration[]=[]
  if (cursor && cursor.depth>0 && cursor.parent.isTextblock) {
    const block=cursor.parent
    const pos=cursor.before()
    const symbol=block.type.name==='heading' ? '#'.repeat(block.attrs.level)
      : block.type.name==='codeBlock' ? '```'+(block.attrs.language || '')
      : cursor.depth>1 && cursor.node(-1).type.name==='blockquote' ? '>' : ''
    if (symbol) decorations.push(Decoration.node(pos,pos+block.nodeSize,{'data-marker':symbol}))
    // These ornaments never become editable text or contaminate clipboard/export.
    const marks=cursor.nodeAfter?.marks.length ? cursor.nodeAfter.marks : cursor.nodeBefore?.marks || []
    for (const mark of marks) {
      const left=delimiters[mark.type.name]
      if (!left) continue
      const range=getMarkRange(cursor,mark.type,mark.attrs)
      if (!range) continue
      const right=left==='[' ? ']('+mark.attrs.href+')' : left
      for (const [point,token,side] of [[range.from,left,-1],[range.to,right,1]] as const) {
        decorations.push(Decoration.widget(point,()=>{
          const span=document.createElement('span')
          span.className='md-delimiter'
          span.dataset.token=token
          span.setAttribute('aria-hidden','true')
          return span
        },{side,key:'md'+side+token,ignoreSelection:true}))
      }
    }
  }
  doc.descendants((node,pos,parent)=>{
    if (!node.isText || parent?.type.spec.code || node.marks.some(m=>m.type.spec.code)) return
    // Display older drafts without changing stored text or branch positions.
    for (const {index,0:raw} of node.text!.matchAll(quotedBold)) {
      const start=pos+index, end=start+raw.length
      if (cursor && cursor.pos>start && cursor.pos<end) continue
      decorations.push(Decoration.inline(start,start+2,{class:'math-hidden'}),
        Decoration.inline(start+2,end-2,{nodeName:'strong'}),
        Decoration.inline(end-2,end,{class:'math-hidden'}))
    }
    for (const {index,tex,block,raw} of formulas(node.text!)) {
      if (!tex || tex.length>6000) continue
      const from=pos+index, to=from+raw.length
      if (cursor && cursor.pos>from && cursor.pos<to) {
        decorations.push(Decoration.inline(from,to,{class:'math-source'}))
        continue
      }
      decorations.push(Decoration.inline(from,to,{class:'math-hidden'}))
      const picked=!selection.empty && selection.from<=from && selection.to>=to
      decorations.push(Decoration.widget(from,(view,getPos)=>{
        const span=document.createElement('span')
        span.className=block ? 'math-view math-block' : 'math-view'
        if (picked) span.classList.add('math-picked')
        if (view.editable) span.setAttribute('aria-description','点击编辑公式，拖动选取')
        registerFormula(span,getPos,raw,tex)
        try {
          katex.render(tex,span,{displayMode:block,throwOnError:true,trust:false,strict:'ignore',maxExpand:600,maxSize:30})
        } catch {
          span.textContent=raw
          span.classList.add('math-invalid')
          span.setAttribute('aria-description','公式未能解析，点击编辑源码')
        }
        return span
      },{side:-1,key:'tex:'+raw+':'+picked,ignoreSelection:true}))
    }
  })
  return DecorationSet.create(doc,decorations)
}

export const LiveMarkdown=Extension.create({
  name:'liveMarkdown',
  addProseMirrorPlugins(){
    return [new Plugin({
      state:{
        init:(_,state)=>({focused:false,decorations:decorate(state,false)}),
        apply(tr,old,_before,state){
          const focused=tr.getMeta('focus') ? true : tr.getMeta('blur') ? false : old.focused
          if (focused===old.focused && !tr.docChanged && !tr.selectionSet) return old
          return {focused,decorations:decorate(state,focused)}
        }
      },
      props:{decorations(state){return this.getState(state)?.decorations}}
    })]
  }
})
