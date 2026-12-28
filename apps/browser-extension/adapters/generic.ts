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
  let text=selected.toString().trim()
  if (!text || text.length>32000) return null

  // Keep this code self-contained: executeScript serializes only selectedPageText.
  // A drag can start and end inside the visual layer, below the KaTeX wrapper.
  const common=range.commonAncestorContainer
  const parent=common instanceof Element ? common : common.parentElement
  const root=parent?.closest('.katex') ?? common
  let found=false
  const parts:string[]=[]
  function newline() {
    if (parts.length && !parts.at(-1)?.endsWith('\n')) parts.push('\n')
  }
  function visit(node:Node) {
    if (!range.intersectsNode(node)) return
    if (node instanceof Text) {
      const start=node===range.startContainer ? range.startOffset : 0
      const end=node===range.endContainer ? range.endOffset : node.length
      parts.push(node.data.slice(start,end))
      return
    }
    if (!(node instanceof Element) || node.matches('script,style,template,input,textarea,[contenteditable=true],[hidden]')) return
    const style=getComputedStyle(node)
    if (style.display==='none' || style.visibility==='hidden' || style.userSelect==='none') return
    if (node.matches('.katex')) {
      const visual=node.querySelector('.katex-html')
      const tex=node.querySelector('.katex-mathml annotation[encoding="application/x-tex"]')?.textContent?.trim()
        || node.getAttribute('data-math')?.trim()
      if (visual && tex) {
        found=true
        if (!range.intersectsNode(visual)) return
        // Do not expand a partial selection into the entire equation.
        const walker=document.createTreeWalker(visual,NodeFilter.SHOW_TEXT)
        let first:Text|undefined,last:Text|undefined
        for (let part=walker.nextNode();part;part=walker.nextNode()) {
          if (!part.textContent?.replace(/[\s\u200b]/g,'')) continue
          first??=part as Text
          last=part as Text
        }
        if (!first || !last || range.comparePoint(first,0)!==0 || range.comparePoint(last,last.length)!==0) {
          visit(visual)
          return
        }
        const display=!!node.closest('.katex-display')
        if (display) newline()
        const source=tex.replace(/\r\n?|\n/g,' ')
        parts.push(display ? '\\['+source+'\\]' : '\\('+source+'\\)')
        if (display) newline()
        return
      }
    }
    const block=node.matches('p,div,li,blockquote,pre,h1,h2,h3,h4,h5,h6,br')
    if (block) newline()
    for (const child of node.childNodes) visit(child)
    if (block) newline()
  }
  visit(root)
  if (found) text=parts.join('').trim()
  return capture(text)
}

export function pageAdapter(execute:()=>Promise<unknown>):CapturePort {
  return {async capture(){
    const raw=await execute()
    return raw?selection(raw):null
  }}
}
