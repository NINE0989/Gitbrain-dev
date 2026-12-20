import { beginDrag, mathRange, setRange, type DragStart } from './mathSelection.ts'
import { useEffect, useRef } from 'react'
import type { Editor } from '@tiptap/react'

export type Scope = { reopen?: boolean; from: number; to: number; head: number; text: string; snapshot: Editor['state']['doc'] }
export function selected(ed: Editor): Scope {
  const { from, to, head } = ed.state.selection
  return { from, to, head, text: ed.state.doc.textBetween(from, to, '\n',
    n => n.type.name === 'hardBreak' ? '\n' : ''), snapshot: ed.state.doc }
}

// Wait until a drag or keyboard selection ends. Focusing a text field while
// ProseMirror is extending the selection breaks both IME input and long drags.
export function useSelection(editor:Editor, enabled:boolean, change:(scope?:Scope,branchId?:string)=>void) {
  const latest = useRef(change)
  latest.current = change
  useEffect(()=>{
    if (!enabled) return
    const node=editor.view.dom
    let frame=0, dragging:DragStart|undefined
    function settle(branchId?:string,math?:ReturnType<typeof mathRange>) {
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>{
        if (dragging || editor.isDestroyed || editor.view.composing || !editor.isFocused) return
        // Chromium may deliver the last selectionchange after keyup / pointerup.
        // Read both native endpoints before anchoring, including backwards drags.
        const range=window.getSelection()
        if (math) setRange(editor,math.anchor,math.head)
        else if (range?.anchorNode && range.focusNode && node.contains(range.anchorNode) && node.contains(range.focusNode)) {
          const anchor=editor.view.posAtDOM(range.anchorNode,range.anchorOffset)
          const head=editor.view.posAtDOM(range.focusNode,range.focusOffset)
          setRange(editor,anchor,head)
        }
        const scope=selected(editor)
        latest.current(scope.text.trim() ? scope : undefined, branchId)
      })
    }
    function cancel() {cancelAnimationFrame(frame)}
    function down(e:PointerEvent) {
      if (e.button!==0) return
      cancel()
      dragging=beginDrag(editor,e)
      if (dragging.formula && e.pointerType==='mouse') {
        e.preventDefault()
        editor.view.focus()
      }
    }
    function move(e:PointerEvent) {
      if (!dragging?.formula || e.pointerType!=='mouse') return
      const range=mathRange(editor,dragging,e)
      if (range && range.anchor!==range.head) setRange(editor,range.anchor,range.head)
    }
    function up(e:PointerEvent) {
      if (!dragging) return
      const math=e.type==='pointerup' ? mathRange(editor,dragging,e) : undefined
      const dragFrom=dragging.formula?.from ?? 0
      dragging=undefined
      const target=e.target instanceof Element ? e.target : null
      // The visible formula widget precedes the hidden source decoration.
      // A click reopens the branch, a drag still selects the whole TeX range.
      const source=target?.closest('.math-view')?.nextElementSibling
      if (source instanceof HTMLElement && source.dataset.branch && math && math.anchor===math.head && !e.altKey) {
        setRange(editor,dragFrom,dragFrom)
        latest.current(undefined,source.dataset.branch)
        return
      }
      const branch=target?.closest<HTMLElement>('[data-branch]')
      settle(e.type==='pointerup' ? branch?.dataset.branch : undefined,math)
    }
    function key(e:KeyboardEvent) {
      if (!e.isComposing && !e.shiftKey && e.key!=='Escape' &&
        (e.key==='Shift' || e.key.startsWith('Arrow') || e.key==='Home' || e.key==='End')) settle()
    }
    node.addEventListener('pointerdown',down)
    window.addEventListener('pointermove',move)
    window.addEventListener('pointerup',up)
    window.addEventListener('pointercancel',up)
    node.addEventListener('keydown',cancel)
    node.addEventListener('keyup',key)
    return ()=>{
      cancelAnimationFrame(frame)
      node.removeEventListener('pointerdown',down)
      window.removeEventListener('pointermove',move)
      window.removeEventListener('pointerup',up)
      window.removeEventListener('pointercancel',up)
      node.removeEventListener('keydown',cancel)
      node.removeEventListener('keyup',key)
    }
  },[editor,enabled])
}
