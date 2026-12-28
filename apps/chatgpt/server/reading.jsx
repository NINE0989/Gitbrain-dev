import {useLayoutEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Editor,Extension} from '@tiptap/react'
import {Plugin,PluginKey} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {createLowlight,common} from 'lowlight'
import {diffChars} from 'diff'
import {SectionButtons} from '../../web/src/features/document/Outline.tsx'
import {blocks,align} from '../../web/src/features/convergence/blocks.ts'
import {reviewExtensions} from '../../web/src/features/document/editor.ts'
import {parseMarkdown,formulas} from '../../web/src/features/document/markdown.ts'

const languages=createLowlight(common)
const tokens=new WeakMap()
function syntax(doc){
  const decorations=[]
  doc.descendants((node,pos)=>{
    if(node.type.name!=='codeBlock')return
    const language=node.attrs.language?.toLowerCase()
    if(!language || !languages.registered(language) || node.textContent.length>20000)return false
    if(!tokens.has(node)){
      let offset=0
      const spans=[]
      function walk(part){
        const start=offset
        if(part.type==='text')offset+=part.value.length
        else part.children.forEach(walk)
        if(offset>start && part.properties?.className)spans.push([start,offset,part.properties.className.join(' ')])
      }
      try{walk(languages.highlight(language,node.textContent))}catch{spans.length=0}
      tokens.set(node,spans)
    }
    for(const [a,b,style] of tokens.get(node)){
      decorations.push(Decoration.inline(pos+1+a,pos+1+b,{class:style}))
    }
    return false
  })
  return DecorationSet.create(doc,decorations)
}

function codeView(node){
  const dom=document.createElement('div')
  dom.className='code-frame'
  dom.innerHTML='<div class="code-bar" contenteditable="false"><span></span><button type="button" aria-label="复制代码">复制</button></div><pre><code></code></pre>'
  const contentDOM=dom.querySelector('code')
  const button=dom.querySelector('button')
  dom.querySelector('span').textContent=node.attrs.language || '纯文本'
  let timer
  button.onmousedown=e=>e.preventDefault()
  button.onclick=async()=>{
    clearTimeout(timer)
    dom.querySelector('.copy-source')?.remove()
    try{
      await navigator.clipboard.writeText(contentDOM.textContent)
      button.textContent='已复制'
    }catch{
      // Keep fallback selection out of the article so it cannot start a follow-up.
      const field=document.createElement('textarea')
      field.className='copy-source'
      field.readOnly=true
      field.ariaLabel='复制代码原文'
      field.value=contentDOM.textContent
      field.onblur=()=>field.remove()
      dom.querySelector('.code-bar').append(field)
      field.focus({preventScroll:true})
      field.select()
      let copied=false
      try{copied=document.execCommand('copy')}catch{}
      if(copied)field.remove()
      button.textContent=copied?'已复制':'按 Ctrl+C 复制'
    }
    timer=setTimeout(()=>button.textContent='复制',2400)
  }
  return {dom,contentDOM,stopEvent:e=>!contentDOM.contains(e.target) && e.target.closest?.('.code-bar')!=null,
    ignoreMutation:m=>m.type!=='selection' && !contentDOM.contains(m.target),
    destroy:()=>clearTimeout(timer)}
}

const syntaxKey=new PluginKey('code-colors')
export const CodeReading=Extension.create({
  name:'codeReading',
  addProseMirrorPlugins(){
    return [new Plugin({key:syntaxKey,
      state:{init:(_,state)=>syntax(state.doc),apply:(tr,old)=>tr.docChanged?syntax(tr.doc):old},
      props:{decorations:state=>syntaxKey.getState(state),nodeViews:{codeBlock:codeView}}
    })]
  }
})

function Sections({editor}){
  const [folds,setFolds]=useState([])
  const [,refresh]=useState(0)
  useLayoutEffect(()=>{
    const update=({transaction})=>{if(transaction.docChanged)refresh(n=>n+1)}
    editor.on('transaction',update)
    return ()=>editor.off('transaction',update)
  },[editor])
  return <SectionButtons editor={editor} collapsed={false} folds={folds} fold={setFolds}/>
}

export function mountSections(editor,root){
  const host=document.createElement('div')
  root.append(host)
  const controls=createRoot(host)
  controls.render(<Sections editor={editor}/>)
  return ()=>controls.unmount()
}

// The review is a read-only projection. Never serialize it back into a proposal.
const reviewKey=new PluginKey('inline-review')
const changes=Extension.create({
  name:'inlineReview',
  addProseMirrorPlugins(){
    return [new Plugin({key:reviewKey,
      state:{init:()=>DecorationSet.empty,apply:(tr,old)=>tr.getMeta(reviewKey) || (tr.docChanged?DecorationSet.empty:old)},
      props:{decorations:state=>reviewKey.getState(state)}
    })]
  }
})
let previews
export function reviewChanges(before,after){
  previews??=['before','after'].map(id=>new Editor({
    element:document.createElement('div'),editable:false,extensions:[...reviewExtensions,changes]
  }))
  const [a,b]=previews.map((editor,i)=>{
    editor.commands.setContent(parseMarkdown(editor,i?after:before),{emitUpdate:false})
    return blocks(editor.state.doc)
  })
  const marks=[[],[]]
  for(const r of align(a,b)){
    const x=a[r.fromA],y=b[r.fromB]
    // Keep math, code fences and complex blocks intact. Only split plain text.
    const simple=item=>item.node.type.name==='paragraph' && item.node.childCount===1 &&
      item.node.firstChild.isText && !item.node.firstChild.marks.length && item.node.textContent.length<4000 &&
      !formulas(item.node.textContent).length
    if(r.toA-r.fromA===1 && r.toB-r.fromB===1 && simple(x) && simple(y)){
      const parts=diffChars(x.node.textContent,y.node.textContent,{maxEditLength:512})
      if(parts){
        let left=x.pos+1,right=y.pos+1
        for(const part of parts){
          const n=part.value.length
          if(part.removed)marks[0].push(Decoration.inline(left,left+n,{class:'removed'}))
          if(part.added)marks[1].push(Decoration.inline(right,right+n,{class:'added'}))
          if(!part.added)left+=n
          if(!part.removed)right+=n
        }
        continue
      }
    }
    for(const item of a.slice(r.fromA,r.toA))marks[0].push(Decoration.node(item.pos,item.pos+item.node.nodeSize,{class:'removed'}))
    for(const item of b.slice(r.fromB,r.toB))marks[1].push(Decoration.node(item.pos,item.pos+item.node.nodeSize,{class:'added'}))
  }
  previews.forEach((editor,i)=>{
    editor.view.dispatch(editor.state.tr.setMeta(reviewKey,DecorationSet.create(editor.state.doc,marks[i])))
    const copy=editor.view.dom.cloneNode(true)
    document.getElementById(i?'after':'before').replaceChildren(...copy.childNodes)
  })
}
