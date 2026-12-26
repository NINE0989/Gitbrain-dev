import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { Editor, EditorEvents } from '@tiptap/react'
import { generationSlot, readAnswer } from '@gitbrain/runtime'
import { useAssist, useLocalContext } from '../intelligence/client.ts'
import { Icon } from '../../icons.tsx'
import { currentQuery } from './context.ts'
import type { Draft } from './workspace.ts'

import { parseMarkdown } from './markdown.ts'
import type {Attachment} from '@gitbrain/runtime'
import {defaultInstruction,useMedia} from '../media/useMedia.tsx'

export function WritingProgress({writing}:{writing:boolean}) {
  const [seconds,setSeconds] = useState(0)
  useEffect(()=>{
    if (writing) return
    const start = Date.now()
    const timer = window.setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000)
    return ()=>window.clearInterval(timer)
  },[writing])
  return <div className="progress">
    <div className="progress-label">
      <span className="pulse-bars"><b/><b/><b/><b/><b/></span>
      {writing ? '正在写入正文' : seconds<8 ? '正在等待回答' : '仍在等待模型响应'}
      {!writing && seconds>=3 && <small aria-hidden="true">{seconds} 秒</small>}
    </div>
    {!writing && <div className="skeleton"><span/><span/><span/></div>}
  </div>
}

export function useWriter(editor:Editor, draft:Draft, setDraft:Dispatch<SetStateAction<Draft>>, prompt:string, locked:boolean,
  takeFiles:(()=>Attachment[])|undefined, hidden:boolean) {
  const [slot] = useState(generationSlot)
  const field = useRef<HTMLTextAreaElement>(null)
  const [running,setRunning] = useState(false)
  const [input,setInput] = useState('')
  const media=useMedia(field,setInput,locked || hidden || running)
  const ready=!media.busy && !!(input.trim() || media.files.length)
  const assist=useAssist()
  useLocalContext(editor,input,running?undefined:draft.body)
  const [status,setStatus] = useState('')
  const [error,setError] = useState('')
  const interrupt = useCallback(()=>{
    if (!slot.cancel()) return
    setRunning(false)
    setStatus('已暂停')
  },[slot])
  useEffect(()=>{
    const edited = ({transaction}:EditorEvents['update'])=>{
      if (!transaction.getMeta('writer')) interrupt()
    }
    const selection = ()=>{ if (editor.isFocused && !editor.state.selection.empty) interrupt() }
    const node = editor.view.dom
    editor.on('update',edited).on('selectionUpdate',selection)
    node.addEventListener('compositionstart',interrupt)
    return ()=>{
      slot.cancel()
      editor.off('update',edited).off('selectionUpdate',selection)
      node.removeEventListener('compositionstart',interrupt)
    }
  },[slot,editor,interrupt])

  async function send(instruction:string, first=false, files=media.files) {
    if (locked || media.busy || editor.isDestroyed || editor.view.composing) return
    if (!instruction.trim() && files.length) instruction=defaultInstruction
    if (!instruction.trim()) return
    const ticket = slot.begin()
    let expected = editor.state.doc
    const start = editor.isEmpty ? 0 : expected.content.size
    const query = first ? undefined : currentQuery(expected,draft.title,draft.directions ?? [])
    field.current?.focus({preventScroll:true})
    setRunning(true)
    setDraft(d=>d.directions?.at(-1)===instruction ? d :
      {...d, directions:[...(d.directions ?? []),instruction].slice(-3)})
    setInput('')
    media.setFiles([])
    setError('')
    setStatus('等待回答…')
    let answer = '', applied = '', last = 0
    let checkMemory:(()=>void)|undefined
    function flush() {
      if (!ticket.current() || answer === applied || !answer.trim()) return
      if (editor.isDestroyed || editor.view.composing || editor.state.doc !== expected) { interrupt(); return }
      checkMemory?.()
      // Only replace this request's suffix. An edit invalidates the whole ticket.
      const body = editor.schema.nodeFromJSON(parseMarkdown(editor,answer,true))
      const transaction = editor.state.tr.replaceWith(start,expected.content.size,body.content)
        .setMeta('writer',true).setMeta('addToHistory',false)
      editor.view.dispatch(transaction)
      expected = editor.state.doc
      applied = answer
      last = performance.now()
    }
    try {
      const {response,ensureCurrent} = await assist({action:first?'start':'continue',instruction,context:[],query,turns:[],
        attachments:files.length?files:undefined},ticket.signal)
      checkMemory=ensureCurrent
      await readAnswer(response,delta=>{
        if (!ticket.current()) return
        if (!applied && delta.trim()) setStatus('正在写入…')
        answer += delta
        if (!applied || performance.now()-last>=65) flush()
      },phase=>{
        if (ticket.current()) setStatus(phase==='searching'?'正在联网查找…':'正在核对来源…')
      })
      flush()
      if (!ticket.current()) return
      if (!answer.trim()) throw Error('没有收到文字，请重试。')
      setStatus('')
    } catch (err) {
      if (!ticket.current()) return
      if (answer!==applied) { try { flush() } catch { /* Preserve the last valid document. */ } }
      setStatus('')
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : '请求中断，请稍后重试。')
      setInput(instruction)
      media.setFiles(files)
    } finally {
      if (ticket.current()) { ticket.finish(); setRunning(false) }
    }
  }
  const opened = useRef(false)
  useEffect(()=>{
    if (prompt && !opened.current) { opened.current=true; void send(prompt,true,takeFiles?.() ?? []) }
  },[prompt])
  const progress = running && <WritingProgress writing={status==='正在写入…'}/>
  const dock = <div className="dock" inert={locked} onKeyDown={e=>{
    if (e.key==='Escape' && !e.nativeEvent.isComposing) interrupt()
  }}>
    {error && <div className="request-error" role="alert">
      <span>{error}</span>
      <button onClick={()=>void send(input,editor.isEmpty && !!prompt && input===prompt)}><Icon name="retry" size={15}/>重试</button>
    </div>}
    {media.shelf}
    <div className="compose">
      {!running && media.buttons}
      {running && <span className="writing" role="status">{status}</span>}
      <textarea rows={1} ref={field} aria-label="继续话题" value={input} onPaste={media.paste}
        placeholder={running ? '输入新方向即可暂停…' : status ? '已暂停，接下来想写什么？' : '继续追问，或换个方向…'}
        onCompositionStart={interrupt} onChange={e=>{interrupt(); setError(''); setInput(e.target.value)}}
        onKeyDown={e=>{
          if (e.key==='Enter' && !e.shiftKey && !e.repeat && e.keyCode!==229 && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (!running) void send(input.trim())
          }
        }}/>
      {!running && status && !input && <button onClick={()=>void send('从文末接着写，延续上次要求。')}>继续写</button>}
      {running ? <button className="stop" aria-label="停止写入" title="停止写入" onClick={interrupt}><b/></button> :
        <button className="primary send" aria-label="发送并续写" title="发送并续写" disabled={!ready}
          onClick={()=>void send(input.trim())}><Icon name="arrow" size={19}/></button>}
    </div>
  </div>
  return { dock, interrupt, progress, running }
}
