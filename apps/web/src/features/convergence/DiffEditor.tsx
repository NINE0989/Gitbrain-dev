import {useLayoutEffect,useRef,useState} from 'react'
import {EditorState} from '@codemirror/state'
import {EditorView,keymap} from '@codemirror/view'
import {defaultKeymap,history,historyKeymap} from '@codemirror/commands'
import {unifiedMergeView,getChunks,goToNextChunk,goToPreviousChunk} from '@codemirror/merge'
import {Icon} from '../../icons.tsx'

// Only this temporary document is editable. Red lines are widgets and never
// participate in copy, undo, persistence or the accepted Markdown.
export default function DiffEditor({original,initial,change}:{
  original:string; initial:string; change:(text:string)=>void
}) {
  const host=useRef<HTMLDivElement>(null)
  const editor=useRef<EditorView>(undefined)
  const [count,setCount]=useState(0)
  const start=useRef(initial)
  function jump(forward:boolean) {
    const view=editor.current
    if (!view) return
    if (forward) goToNextChunk(view)
    else goToPreviousChunk(view)
    view.focus()
    // Leave room for the deleted lines above the editable side of the hunk.
    view.dispatch({effects:EditorView.scrollIntoView(view.state.selection.main.head,{y:'center'})})
  }
  useLayoutEffect(()=>{
    const view=new EditorView({
      parent:host.current!,
      state:EditorState.create({doc:start.current,extensions:[
        history(),keymap.of([...historyKeymap,...defaultKeymap]),EditorView.lineWrapping,
        EditorView.contentAttributes.of({'aria-label':'收束结果','aria-multiline':'true',spellcheck:'false'}),
        unifiedMergeView({original,mergeControls:false,syntaxHighlightDeletions:false,gutter:false}),
        EditorView.updateListener.of(update=>{
          if (!update.docChanged) return
          change(update.state.doc.toString())
          setCount(getChunks(update.state)?.chunks.length??0)
        })
      ]})
    })
    editor.current=view
    const chunks=getChunks(view.state)?.chunks??[]
    setCount(chunks.length)
    const first=chunks[0]
    if (first && first.fromB>0) view.dispatch({effects:EditorView.scrollIntoView(
      Math.min(first.fromB,view.state.doc.length),{y:'center'})})
    return ()=>{editor.current=undefined;view.destroy()}
  },[original,change])
  return <>
    <div className="review-key">
      <span className="added">＋ 新增</span>{!!original && <span className="removed">− 删除</span>}
      {count>1 && <div className="change-nav">
        <button aria-label="上一处改动" onClick={()=>jump(false)}><Icon name="down" size={16}/></button>
        <small>{count} 处改动</small>
        <button aria-label="下一处改动" onClick={()=>jump(true)}><Icon name="down" size={16}/></button>
      </div>}
      <small>{count?'可直接编辑 Markdown':'尚无改动'}</small>
    </div>
    <div ref={host} className="diff-editor" data-empty-base={!original}/>
  </>
}
