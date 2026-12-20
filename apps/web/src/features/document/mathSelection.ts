import type { Editor } from '@tiptap/react'
import { TextSelection } from '@tiptap/pm/state'

type Formula = {from:number;to:number;cursor:number}
type Point = { clientX:number;clientY:number }
export type DragStart = Point & { formula?:Formula; pos?:number }
const positions=new WeakMap<Element,()=>Formula|undefined>()

export function registerFormula(node:HTMLElement,getPos:()=>number|undefined,raw:string,tex:string) {
  positions.set(node,()=>{
    const from=getPos()
    if (from!==undefined) return {from,to:from+raw.length,cursor:from+raw.indexOf(tex)+tex.length}
  })
}
// The editable source is display:none, so its DOM range may have a zero rect.
export function formulaRect(root:HTMLElement,pos:number,edge:'from'|'to') {
  for (const node of root.querySelectorAll('.math-view')) {
    const range=positions.get(node)?.()
    if (range?.[edge]===pos) {
      const rect=node.getBoundingClientRect()
      return {left:edge==='from'?rect.left:rect.right,top:rect.top,bottom:rect.bottom}
    }
  }
}

function hit(editor:Editor,point:Point) {
  const el=document.elementFromPoint(point.clientX,point.clientY)?.closest('.math-view')
  return el && editor.view.dom.contains(el) ? positions.get(el)?.() : undefined
}
function position(editor:Editor,point:Point) {
  return editor.view.posAtCoords({left:point.clientX,top:point.clientY})?.pos
}

export function beginDrag(editor:Editor,e:Point):DragStart {
  return {clientX:e.clientX,clientY:e.clientY,formula:hit(editor,e),pos:position(editor,e)}
}

// KaTeX is a zero-length widget immediately before its hidden source.
// Resolve both visual endpoints to whole formulas, preserving drag direction.
export function mathRange(editor:Editor,start:DragStart,end:Point) {
  const a=start.formula,b=hit(editor,end)
  if (!a && !b) return
  if (Math.hypot(end.clientX-start.clientX,end.clientY-start.clientY)<3) {
    if (a && editor.isEditable) return {anchor:a.cursor,head:a.cursor}
    return
  }
  const left=a?.from ?? start.pos, right=b?.from ?? position(editor,end)
  if (left===undefined || right===undefined) return
  const backwards=right<left || (right===left && !a && !!b && end.clientX<start.clientX)
  const anchor=a ? backwards?a.to:a.from : left
  const head=b ? backwards?b.from:b.to : right
  return {anchor,head}
}

export function setRange(editor:Editor,anchor:number,head:number) {
  const {doc,selection}=editor.state
  if (anchor<0 || head<0 || anchor>doc.content.size || head>doc.content.size ||
      (anchor===selection.anchor && head===selection.head)) return
  if (doc.resolve(anchor).parent.inlineContent && doc.resolve(head).parent.inlineContent)
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc,anchor,head)))
}
