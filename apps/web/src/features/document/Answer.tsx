import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { beginDrag, mathRange, type DragStart } from './mathSelection.ts'
import { LiveMarkdown } from './LiveMarkdown.ts'
import { parseMarkdown } from './markdown.ts'

const extensions=[StarterKit.configure({ link:{openOnClick:false},underline:false }),Markdown,LiveMarkdown]

export function Answer({value,quote}:{value:string;quote?:(value:string,excerpt:string)=>void}) {
  const drag=useRef<DragStart>(undefined)
  function capture(e?:PointerEvent) {
    if (!quote) return
    const selection=window.getSelection()
    const root=editor.view.dom
    const math=e && drag.current && mathRange(editor,drag.current,e)
    drag.current=undefined
    let start:number,end:number
    if (math) {
      start=Math.min(math.anchor,math.head)
      end=Math.max(math.anchor,math.head)
    } else {
      if (!selection?.rangeCount || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return
      const range=selection.getRangeAt(0)
      start=editor.view.posAtDOM(range.startContainer,range.startOffset)
      end=editor.view.posAtDOM(range.endContainer,range.endOffset)
    }
    if (start<0 || end<start) return
    const doc=editor.state.doc
    const text=doc.textBetween(start,end,'\n').trim()
    quote(text,doc.textBetween(Math.max(0,start-900),Math.min(doc.content.size,end+900),'\n').trim())
  }
  const editor=useEditor({extensions,editable:false,immediatelyRender:true,
    editorProps:{attributes:{class:'answer-prose'}}})
  useLayoutEffect(()=>{
    editor.commands.setContent(parseMarkdown(editor,value,true),{emitUpdate:false})
  },[editor,value])
  return <EditorContent onPointerDown={e=>{drag.current=beginDrag(editor,e)}} onPointerUp={capture} onKeyUp={e=>{if (e.key==='Shift') capture()}} editor={editor} aria-label="选区答复" className="answer-preview"/>
}
