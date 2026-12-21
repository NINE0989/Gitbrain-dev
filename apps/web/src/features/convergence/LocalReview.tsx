import {useLayoutEffect,useState,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Extension,type Editor} from '@tiptap/react'
import {Plugin,PluginKey} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import type {Anchor} from '@gitbrain/runtime'

// A view-only widget keeps the preview next to its passage without putting
// proposal text into the document, its undo stack, or the model context.
const key=new PluginKey<DecorationSet>('local-review')
export const ReviewSlot=Extension.create({
  name:'reviewSlot',
  addProseMirrorPlugins(){
    return [new Plugin({
      key,
      state:{
        init:()=>DecorationSet.empty,
        apply(tr,old) {
          return tr.getMeta(key)??(tr.docChanged?DecorationSet.empty:old)
        }
      },
      props:{decorations:state=>key.getState(state)}
    })]
  }
})

export function LocalReview({editor,anchor,visible,children}:{
  editor:Editor;anchor:Anchor;visible:boolean;children:ReactNode
}) {
  const [slot]=useState(()=>document.createElement('div'))
  useLayoutEffect(()=>{
    if (!visible || editor.isDestroyed) return
    const {doc}=editor.state
    const end=doc.resolve(anchor.to)
    const after=end.depth?end.after(1):anchor.to
    const marks=DecorationSet.create(doc,[
      Decoration.inline(anchor.from,anchor.to,{class:'review-range'}),
      Decoration.widget(after,slot,{ignoreSelection:true,stopEvent:()=>true})
    ])
    editor.view.dispatch(editor.state.tr.setMeta(key,marks).setMeta('addToHistory',false))
    const frame=requestAnimationFrame(()=>{
      const rect=slot.getBoundingClientRect()
      const main=slot.closest('main')
      if (slot.closest('.solo')) {
        if (main && rect.bottom>main.getBoundingClientRect().bottom) main.scrollBy(0,rect.top-100)
      } else if (rect.bottom>innerHeight-80 || rect.top<80) {
        slot.dispatchEvent(new CustomEvent('gitbrain:reveal',{bubbles:true,detail:{top:rect.top,align:true}}))
      }
    })
    return ()=>{
      cancelAnimationFrame(frame)
      if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(key,DecorationSet.empty).setMeta('addToHistory',false))
    }
  },[editor,anchor,slot,visible])
  return createPortal(children,slot)
}
