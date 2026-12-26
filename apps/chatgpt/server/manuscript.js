import {Outline} from '../../web/src/features/document/Outline.tsx'
import {CodeReading,mountSections} from './reading.jsx'
import { Editor, Extension } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { documentExtensions } from '../../web/src/features/document/editor.ts'
import { parseMarkdown, markdownOf } from '../../web/src/features/document/markdown.ts'
import { beginDrag, mathRange, setRange } from '../../web/src/features/document/mathSelection.ts'

// ProseMirror positions include block boundaries. MCP stores UTF-16 offsets in
// the original Markdown. Verify the location by parsing a marked source copy.
function sourceOffset(editor, source, from, quote) {
  const doc = editor.state.doc
  const before = doc.textBetween(0,from,'')
  const expected = before + doc.textContent.slice(before.length + quote.length)
  let marker = '\uE100'
  while (source.includes(marker) || doc.textContent.includes(marker)) marker += '\uE100'
  let start = source.indexOf(quote)
  for (let attempts=0; start>=0 && attempts<32; attempts++) {
    const marked = source.slice(0,start) + marker + source.slice(start+quote.length)
    const parsed = editor.schema.nodeFromJSON(parseMarkdown(editor,marked))
    if (parsed.textContent.indexOf(marker) === before.length &&
        parsed.textContent.replace(marker,'') === expected) return start
    start = source.indexOf(quote,start+1)
  }
  throw Error('选区跨越 Markdown 标记或定位不明确，请切换到源码模式重新划选')
}

const anchors = new PluginKey('canvas-anchors')
const branchMarks = Extension.create({
  name:'canvasAnchors',
  addProseMirrorPlugins() {
    return [new Plugin({
      key:anchors,
      state:{
        init:()=>DecorationSet.empty,
        apply:(tr,old)=>tr.getMeta(anchors) ?? old.map(tr.mapping,tr.doc)
      },
      props:{decorations(state){return anchors.getState(state)}}
    })]
  }
})

// Map an exact Markdown location back into the live document. Ambiguous or
// removed text gets a node-level connector instead of a guessed occurrence.
function mark(editor,value,branch) {
  const {start,quote} = branch.anchor || branch
  if (branch.detached || value.slice(start,start+quote.length)!==quote) return
  const doc = editor.state.doc
  let marker = '\uE100'
  while (value.includes(marker) || doc.textContent.includes(marker)) marker+='\uE100'
  const marked=value.slice(0,start)+marker+value.slice(start+quote.length)
  const text=editor.schema.nodeFromJSON(parseMarkdown(editor,marked)).textContent
  const offset=text.indexOf(marker)
  if (offset<0 || text.replace(marker,()=>quote)!==doc.textContent) return
  let count=0, from
  doc.descendants((node,pos)=>{
    if (!node.isText) return
    if (offset>=count && offset<count+node.text.length) from=pos+offset-count
    count+=node.text.length
  })
  if (from==null || from+quote.length>doc.content.size || doc.textBetween(from,from+quote.length)!==quote) return
  return Decoration.inline(from,from+quote.length,{'data-branch':branch.request,class:'branch-mark'})
}

export function manuscript(id, change, select) {
  const root = document.getElementById(id)
  const source = document.getElementById(id+'-source')
  let value = '', original = '', baseline, drag
  const editor = new Editor({
    element:root, extensions:[...documentExtensions,branchMarks,Outline,CodeReading], editable:false,
    editorProps:{attributes:{role:'textbox','aria-multiline':'true','aria-label':id==='question'?'原题':id==='answer'?'解答':'分支正文'}},
    onUpdate({editor}) {
      value = editor.state.doc.eq(baseline) ? original : markdownOf(editor)
      change()
    },
    onSelectionUpdate({editor}) {
      const {doc,selection:{from,to,head,empty}} = editor.state
      if (empty || !source.hidden) return
      const quote = doc.textBetween(from,to,'\n')
      if (quote.trim()) selected(from,to,head,quote)
    }
  })
  const unmount=mountSections(editor,root)
  function selected(from,to,head,quote) {
    select(quote,()=>sourceOffset(editor,value,from,quote),{
      editor,scope:{from,to,head,snapshot:editor.state.doc}
    })
  }
  // The host can move focus before ProseMirror handles selectionchange.
  // Capture plain text in this editor only, leaving formula widgets to mathRange.
  function captureRange() {
    if (!source.hidden || !editor.isEditable || editor.view.composing) return
    const selection = document.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return
    const range = selection.getRangeAt(0)
    const {view,state} = editor
    if (!view.dom.contains(range.startContainer) || !view.dom.contains(range.endContainer)) return
    const from = view.posAtDOM(range.startContainer,range.startOffset)
    const to = view.posAtDOM(range.endContainer,range.endOffset)
    if (from < 0 || to <= from || to > state.doc.content.size) return
    if (state.selection.from === from && state.selection.to === to) return
    const quote = state.doc.textBetween(from,to,'\n')
    if (quote.trim() && quote === range.toString()) selected(from,to,selection.focusNode===range.startContainer && selection.focusOffset===range.startOffset ? from : to,quote)
  }
  document.addEventListener('selectionchange',captureRange)
  root.addEventListener('mousedown',e=>{drag=beginDrag(editor,e)})
  root.addEventListener('mouseup',e=>{
    const range = drag && mathRange(editor,drag,e)
    drag = undefined
    if (range) {
      editor.view.focus()
      setRange(editor,range.anchor,range.head)
    }
  })
  source.oninput = () => { value = source.value; change() }
  source.onselect = () => {
    const start = source.selectionStart
    const quote = source.value.slice(start,source.selectionEnd)
    if (quote.trim()) select(quote,()=>start,{source})
  }
  function display() {
    editor.commands.setContent(parseMarkdown(editor,value),{emitUpdate:false})
    baseline = editor.state.doc
    original = value
  }
  return {
    destroy() {
      document.removeEventListener('selectionchange',captureRange)
      unmount()
      editor.destroy()
    },
    anchor(branches) {
      const marks = branches.map(b=>mark(editor,value,b)).filter(Boolean)
      editor.view.dispatch(editor.state.tr.setMeta(anchors,DecorationSet.create(editor.state.doc,marks)).setMeta('addToHistory',false))
    },
    read:()=>value,
    load(text) {
      if (value === text && baseline) return
      value = text
      source.value = text
      display()
    },
    lock(busy) {
      editor.setEditable(!busy,false)
      source.readOnly = busy
    },
    showSource(show) {
      if (show) source.value = value
      else display()
      source.hidden = !show
      root.hidden = show
    }
  }
}
