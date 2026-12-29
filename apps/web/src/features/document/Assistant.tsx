import {DshDraft} from '../../adapters/DshDraft.tsx'
import {inDsh} from '../../adapters/dsh.ts'
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { TopicContext, useAssist, useLocalContext } from '../intelligence/client.ts'
import {NodeId} from '../convergence/surfaces.ts'
import {selectedPoint} from '../intelligence/useKnowledgePoints.ts'
import {explore} from '../intelligence/points.ts'
import { historyUntil, completedAnswer } from '@gitbrain/runtime'
import { Icon } from '../../icons.tsx'
import { useAnchor } from './Anchor.ts'
import { currentQuery, type Turn } from './context.ts'
import { excerptTitle, parseMarkdown } from './markdown.ts'
import { QuotePreview } from './QuotePreview.tsx'
import type { Scope } from './Manuscript.tsx'
import type { Branch, useBranches } from './branches.ts'
import { Answer } from './Answer.tsx'

import { WritingProgress } from './Writer.tsx'
import {useMedia} from '../media/useMedia.tsx'
import type { Fork } from '../../Board.tsx'

const hintKey='gitbrain:hint:background-question:1'
let shownInTab=false

// Mount only while a question is pending. Reopening the same job is not a
// second first use. Browsers that block storage still get one hint per page.
function BackgroundHint() {
  const [show]=useState(()=>{
    if (shownInTab) return false
    try { return !localStorage.getItem(hintKey) } catch { return true }
  })
  useLayoutEffect(()=>{
    if (!show) return
    shownInTab=true
    try { localStorage.setItem(hintKey,'1') } catch { /* in-memory fallback */ }
  },[show])
  return show?<small>收起后继续生成，点击正文高亮可查看。</small>:null
}

type Props = {
  converge:(instruction:string,turn?:number,quote?:string)=>void
  reviewing:boolean
  fork:(request:Fork,background:boolean)=>void
  editor:Editor; title:string; directions:string[]; scope:Scope; branch?:Branch
  tasks:ReturnType<typeof useBranches>; remove:(id:string)=>void
  apply:(branch:Branch,turn:Turn,append:boolean)=>void; close:()=>void
}

export function Assistant({converge,reviewing,fork,editor,title,directions,scope,branch,tasks,remove,apply,close}:Props) {
  const job=tasks.job(branch?.id)
  const topic=useContext(TopicContext),node=useContext(NodeId)
  const [input,setInput]=useState(job?.input ?? '')
  const [quote,setQuote]=useState(job?.quote ?? '')
  const [excerpt,setExcerpt]=useState(job?.excerpt ?? '')
  const pending=branch?.status==='pending'
  const field=useRef<HTMLTextAreaElement>(null)
  const media=useMedia(field,setInput,pending,scope,discardRetry)
  const asking=!!(quote || input.trim() || media.files.length)
  const [error,setError]=useState('')
  const [index,setIndex]=useState<number>()
  const [edit,setEdit]=useState<string>()
  const [deleting,setDeleting]=useState(false)
  const panel=useRef<HTMLDivElement>(null)
  const visible=useRef<Scope|null>(null)

  const turns=branch?.turns ?? []
  const current=index ?? turns.length-1
  const turn=turns[current]
  const answer=edit ?? turn?.answer ?? ''
  const history=historyUntil(turns,current)
  const assist=useAssist()
  useLocalContext(editor,pending?'':input,undefined,scope)
  useAnchor(editor,scope,panel)
  function stop() {
    if (branch) tasks.stop(branch.id)
    setError('')
  }
  function discardRetry() {
    if (job?.error) stop()
  }
  function select(i?:number) {
    setQuote('')
    setExcerpt('')
    setIndex(i)
    setEdit(undefined)
    setDeleting(false)
  }
  const previousJob=useRef(job)
  useLayoutEffect(()=>{
    visible.current=scope
    select(job?.turn)
    // Let an unsent question follow a corrected selection. A submitted
    // question and its attachments belong only to the original highlight.
    if (job || previousJob.current) setInput(job?.input ?? '')
    setQuote(job?.quote ?? '')
    setExcerpt(job?.excerpt ?? '')
    media.setFiles(job?.files ?? [])
    setError('')
    return ()=>{visible.current=null}
  },[scope])
  // A response may finish after the original popover was closed and reopened.
  // Clear the restored fields only on success, not when typing cancels a job.
  useLayoutEffect(()=>{
    const prior=previousJob.current
    previousJob.current=job
    if (prior && !prior.error && !job && branch?.id===prior.anchor.id && turns.length>prior.anchor.turns.length) {
      select()
      setInput('')
      media.setFiles([])
    }
  },[job,branch?.id,turns.length])
  useEffect(()=>{
    function outside(e:PointerEvent) {
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return
      if (!(e.target instanceof Node) || panel.current?.contains(e.target) || editor.view.dom.contains(e.target)) return
      close()
    }
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[editor,close])
  // Enter must already be intercepted on the first painted selection frame.
  useLayoutEffect(()=>{
    const root=editor.view.dom
    function selectionKey(e:KeyboardEvent) {
      if (e.isComposing || e.keyCode===229 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if (e.key==='Enter' && !editor.state.selection.empty &&
          editor.state.selection.from===scope.from && editor.state.selection.to===scope.to) {
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) void submit()
        return
      }
      if (e.key==='Tab') {
        e.preventDefault()
        e.stopPropagation()
        field.current?.focus({preventScroll:true})
      }
    }

    root.addEventListener('keydown',selectionKey,true)
    return ()=>root.removeEventListener('keydown',selectionKey,true)
  })
  useEffect(()=>{if (scope.reopen) field.current?.focus({preventScroll:true})},[scope])
  function promote(conversation:Turn[]) {
    if (!branch || !turn || scope.snapshot!==editor.state.doc) return
    // Copy the complete conversation into an independent, editable first revision.
    // The original branch owns its anchor and remains available after promotion.
    const markdown=conversation.map(t=>[
      t.quote ? '> '+t.quote.replaceAll('\n','\n> ') : '',
      '### '+t.question.replaceAll('\n',' '),t.answer
    ].filter(Boolean).join('\n\n')).join('\n\n')
    const content={title:excerptTitle(scope.text),body:parseMarkdown(editor,markdown,true),
      directions:conversation.slice(-3).map(t=>t.question)}
    fork({quote:scope.text,branch:branch.id,turn:conversation.length-1,content,markdown},visible.current!==scope)
  }
  async function submit(expand=job?.error ? job.expand : false) {
    if (pending || media.busy || editor.state.doc!==scope.snapshot || editor.view.composing) return
    const instruction=input.trim() || (media.files.length?'请结合附件和上下文解释选中的内容。':'请结合上下文，进一步解释选中的内容。')
    const query=currentQuery(editor.state.doc,title,directions,scope)
    const context=quote ? [{label:'回答中选中的文字',text:quote},{label:'原文选区',text:scope.text},
      {label:'所选回答片段',text:excerpt}] : []
    const task=tasks.begin(scope,branch,{input,quote,excerpt,expand,turn:current,files:media.files})
    if (!task) return
    const request=task.controller
    setError('')
    try {
      const {response,ensureCurrent}=await assist({action:'selection',text:quote || scope.text,instruction,context,query,turns:history,
        attachments:media.files.length?media.files:undefined},request.signal)
      const answer=await completedAnswer(response)
      if (request.signal.aborted || editor.isDestroyed || scope.snapshot!==editor.state.doc) return
      ensureCurrent()
      const next={question:instruction,answer,quote:quote || undefined}
      tasks.remember(scope,next,task.anchor.id)
      tasks.finish(task)
      if (expand) { promote([...turns,next]); return }
      if (visible.current===scope) {
        field.current?.focus({preventScroll:true})
      }
    } catch (error) {
      if (!request.signal.aborted) tasks.finish(task,error instanceof Error && !(error instanceof TypeError)
        ? error.message : '网络中断，正文未改动。')
    }
  }
  return <div className="assist" role="dialog" aria-label="选区操作" aria-modal="false" ref={panel}>
    <div className="assist-inner">
      <div className="line assist-head">
        <Icon name={turn?'branch':'spark'} size={15}/>
        <blockquote><QuotePreview text={scope.text} scope={scope}/></blockquote>
        {turns.length>1 && <>
          <button disabled={!current || pending} aria-label="上一轮" onClick={()=>{discardRetry();select(current-1)}}>‹</button>
          <small>{current+1} / {turns.length}</small>
          <button disabled={current===turns.length-1 || pending} aria-label="下一轮" onClick={()=>{discardRetry();select(current+1)}}>›</button>
        </>}
        {inDsh && !pending && <DshDraft text={quote||scope.text} answer={answer}/>}
        <button disabled={reviewing || pending || edit!==undefined} aria-label="关联知识点" title="关联知识点" onClick={()=>{
          try {explore({source:selectedPoint(scope,topic,node)});close()}
          catch {setError('请选取一小段正文（最多 500 个字符）。')}
        }}><Icon name="links" size={16}/>关联</button>
        <button disabled={pending || edit!==undefined || reviewing || media.busy || !!media.files.length} aria-label="局部收束" title="按下方输入整理选区和截至本轮的问答，先预览再替换"
          onClick={()=>converge(input,turn?current:undefined,quote)}><Icon name="converge" size={15}/>收束</button>
        <button aria-label="关闭" title={pending ? "收起，继续后台追问" : "关闭 (Esc)"} onClick={close}><Icon name="close" size={15}/></button>
      </div>
      {branch && turn && <>
        <div className="response" key={current}>
          {turn.quote && <blockquote><QuotePreview text={turn.quote}/></blockquote>}
          <div className="branch-question"><QuotePreview text={turn.question}/></div>
          {edit===undefined ? <Answer value={turn.answer} quote={(text,nearby)=>{
              if (pending) return
              if (text!==quote) discardRetry()
              setQuote(text)
              setExcerpt(nearby)
              if (text) field.current?.focus({preventScroll:true})
            }}/> :
            <textarea autoFocus rows={5} aria-label="编辑合并内容" value={edit} onChange={e=>setEdit(e.target.value)}/>}
        </div>
        {!quote && !pending && <div className="line answer-actions">
          {deleting ? <>
            <small>删除本分支的全部问答？</small>
            <button onClick={()=>setDeleting(false)}>取消</button>
            <button className="danger" onClick={()=>remove(branch.id)}>确认删除</button>
          </> : <>
            <button disabled={pending} className="danger" onClick={()=>setDeleting(true)}>删除分支</button>
            <button disabled={pending} onClick={()=>setEdit(edit===undefined?turn.answer:undefined)}>{edit===undefined?'编辑':'取消编辑'}</button>
            <button disabled={pending || !answer.trim()} onClick={()=>apply(branch,{...turn,answer},true)}>追加到段后</button>
            <button disabled={pending || !answer.trim() || answer===scope.text} className="primary"
              onClick={()=>apply(branch,{...turn,answer},false)}>替换选区</button>
          </>}
        </div>}
      </>}
      {pending && <div role="status" className="waiting"><WritingProgress writing={false}/><BackgroundHint key={branch.id}/></div>}
      {quote && <div className="line fork-quote">
        <Icon name="branch" size={15}/>追问<span><QuotePreview text={quote}/></span>
        <button aria-label="取消引用" disabled={pending} onClick={()=>{discardRetry();setQuote('');setExcerpt('')}}><Icon name="close" size={14}/></button>
      </div>}
      {media.shelf}
      <textarea aria-label="指令" ref={field} rows={1} value={input} onPaste={media.paste}
        placeholder={quote ? '继续在弹窗中追问…' : turn ? '继续追问，或输入要求后点收束…' : '按 Tab 提问，或输入要求后点收束…'}
        onKeyDown={e=>{
          if (e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229) {
            e.preventDefault()
            if (!e.repeat) void submit()
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='c' && !input) {
            e.preventDefault()
            void navigator.clipboard.writeText(quote || scope.text).catch(()=>setError('无法复制，请按 Esc 后重新复制。'))
          }
        }}
        onChange={e=>{stop();setInput(e.target.value)}}/>
      {error && <p role="alert">{error}</p>}
      {job?.error && <div className="request-error" role="alert">
        <span>追问失败 · {job.error}</span>
        <button disabled={media.busy} title={job.expand?'重试并展开为节点 (Enter)':'重试 (Enter)'} onClick={()=>void submit()}>
          <Icon name="retry" size={15}/>重试
        </button>
      </div>}
      <div className="line bottom">
        {!pending && media.buttons}
        {!pending && !input.trim() && !media.busy && <small className="explain-tip"><kbd>Enter ↵</kbd> {quote?'解释引用':'直接解释选文'}</small>}
        {turn && !pending && !deleting && edit===undefined && <button className="promote"
          disabled={media.busy} onClick={()=>asking ? void submit(true) : promote(turns)}
          title="将本分支全部问答复制到右侧，保留原文高亮"><Icon name="branch" size={16}/>
          {asking ? '追问并展开' : '展开为节点'}</button>}
        {pending ? <button onClick={stop}><Icon name="square" size={14}/>停止生成</button> :
          <button className="primary" disabled={media.busy} aria-label="发送" title={job?.error && job.expand?'重试并展开为节点 (Enter)':input.trim() ? '发送 (Enter)' : '解释选文 (Enter)'}
            onClick={()=>void submit()}><Icon name="arrow" size={17}/></button>}
      </div>
    </div>
  </div>
}
