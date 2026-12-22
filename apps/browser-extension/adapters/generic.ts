import type {CapturePort} from '@gitbrain/core/v1'
import {selection} from '@gitbrain/bridge'

// Runs in an isolated world. Inspect only the current selection and its ancestors.
export function selectedPageText() {
  const element=document.activeElement
  if (element?.matches('input,textarea')) return null
  const selected=window.getSelection()
  if (!selected || selected.isCollapsed || !selected.rangeCount) return null
  const range=selected.getRangeAt(0)
  function capture(text:string) {
    return text?{version:1 as const,text,title:document.title.slice(0,300),url:location.origin+location.pathname}:null
  }
  // ChatGPT renders some answer code blocks as editable CodeMirror surfaces.
  // Never allow a prompt, an unrelated editor, or a selection crossing its edges.
  function editable(node:Node|null) {
    const parent=node instanceof Element ? node : node?.parentElement
    return parent?.closest('[contenteditable]:not([contenteditable="false"])')
  }
  const editor=editable(element) || editable(range.startContainer) || editable(range.endContainer)
  if (editor) {
    if (location.hostname!=='chatgpt.com' || !editor.matches('.cm-editor .cm-content') ||
        editor.closest('form,#prompt-textarea,[data-message-author-role="user"],[data-turn="user"]') ||
        !editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null
    // Detached ChatGPT code surfaces have no message wrapper. Require an
    // explicit code-editor label there rather than accepting arbitrary textboxes.
    const answer=editor.closest('[data-message-author-role="assistant"],[data-turn="assistant"]')
    if (!answer && !editor.matches('[role="textbox"][aria-label="编辑代码"],[role="textbox"][aria-label="Edit code" i]')) return null
    return capture(selected.toString().trim())
  }
  const text=selected.toString().trim()
  return capture(text)
}

export function pageAdapter(execute:()=>Promise<unknown>):CapturePort {
  return {async capture(){
    const raw=await execute()
    return raw?selection(raw):null
  }}
}
