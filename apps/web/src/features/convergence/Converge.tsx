import type {JSONContent} from '@tiptap/react'
import {useContext,useEffect,useRef,useState} from 'react'
import {
  collect, completedAnswer, convergenceInput, decisionContext, generationSlot, planFor,
  type ConvergenceIntent, type ConvergenceLink, type DraftQuery, type Plan, type RecordEntry, type SnapshotNode, type SourceRef
} from '@gitbrain/runtime'
import {TopicContext,useAssist} from '../intelligence/client.ts'
import {Icon} from '../../icons.tsx'
import {checkLedger,ledger} from './ledger.ts'
import {snapshots,Surfaces,verify} from './surfaces.ts'
import {Review} from './Review.tsx'

export type ReviewData={
  plan:Plan; nodes:SnapshotNode[]; refs:SourceRef[]; log:RecordEntry[]
  base?:JSONContent;body?:JSONContent
  label:string; original:string; result:string; decisions:boolean; remove:string[]
}
type Task={plan:Plan; label:string; review?:ReviewData}
type Request={intent:ConvergenceIntent;instruction?:string;query?:DraftQuery;manual?:boolean;decisions?:boolean;expected?:SnapshotNode}
const describe=(e:unknown)=>e instanceof Error && !(e instanceof TypeError)?e.message:'操作失败，请检查网络和本地存储。'

// The canvas owns each request. Switching the active editor, folding or dismissing
// a popover must not cancel it or redirect the result to a different document.
export function useConvergence(layout:ConvergenceLink[],commit:(data:ReviewData,write:()=>void)=>void) {
  const topic=useContext(TopicContext)
  const registry=useContext(Surfaces)
  const assist=useAssist()
  const [slot]=useState(generationSlot)
  const [selection,setSelection]=useState<string[]>()
  const [instruction,setInstruction]=useState('')
  const [task,setTask]=useState<Task>()
  const [failure,setFailure]=useState<{message:string;request?:Request}>()
  const [minimized,setMinimized]=useState(false)
  const [notice,setNotice]=useState('')
  const live=useRef(true)
  const choices=selection?.filter(id=>layout.some(c=>!c.deleted && c.id===id))
  const locked=new Set(task?.plan.ids)
  const reviewing=!!task?.review && !minimized
  const target=task?.plan.current
  useEffect(()=>{
    if (!reviewing || !target) return
    if (!task.review?.plan.anchor) registry.get(target)?.reveal()
  },[reviewing,target,registry])
  useEffect(()=>{
    live.current=true
    return ()=>{live.current=false;slot.cancel()}
  },[slot])
  useEffect(()=>{
    if (!notice) return
    const timer=setTimeout(()=>setNotice(''),3200)
    return ()=>clearTimeout(timer)
  },[notice])

  function cancel(){
    slot.cancel()
    setTask(undefined)
    setFailure(undefined)
    setMinimized(false)
  }
  function toggle(id:string) {
    if (task) return
    setFailure(undefined)
    setSelection(choices?.includes(id)?choices.filter(x=>x!==id):[...(choices??[]),id])
  }
  function picker(id:string) {
    if (task) {
      if (minimized) setMinimized(false)
      else registry.get(task.plan.current)?.reveal()
      return
    }
    setFailure(undefined)
    setSelection(choices?undefined:[id])
  }
  useEffect(()=>{
    if (!selection) return
    function escape(event:KeyboardEvent) {
      if (event.key==='Escape' && !event.isComposing && !document.querySelector('dialog[open],.assist')) {
        setSelection(undefined)
        setFailure(undefined)
      }
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[selection])
  async function check({plan,nodes,log}:ReviewData) {
    await verify(registry,nodes,plan.ids)
    checkLedger(topic,log)
  }
  async function start(request:Request) {
    if (task) return
    const {intent,query,manual,decisions}=request
    setFailure(undefined)
    setNotice('')
    const ticket=slot.begin()
    let retry:Request|undefined
    try {
      const plan=planFor(layout,intent)
      const nodes=snapshots(registry,plan.ids)
      // A retry may occur after unlocking and editing. Never send stale local
      // passages, selections or an old answer quote with a new document.
      if (request.expected && JSON.stringify(request.expected)!==JSON.stringify(nodes[0]))
        throw Error('原文或分支已变化，请重新划选。')
      const log=ledger(topic)
      const refs=collect(nodes,plan)
      if (intent.kind==='local' && intent.quote)
        refs.push({node:intent.id,label:'回答中的指定片段',text:intent.quote,revision:nodes[0]!.revision})
      const label=intent.kind==='absorb'?'吸纳':intent.kind==='merge'?'归并':plan.range==='local'?'局部收束':
        plan.range==='global'?'合成新节点':'整理本节点'
      const original=plan.range==='global'?'':plan.anchor?.text??nodes[0]!.markdown
      const remove=intent.kind==='merge'||intent.kind==='absorb'?plan.ids.slice(1):[]
      const base=plan.range!=='global'?registry.get(plan.current)!.body(plan.anchor):undefined
      const review:ReviewData={plan,base,nodes,log,refs,label,original,result:original,decisions:!!decisions,remove}
      const pending={plan,label}
      setTask({...pending,review:manual?review:undefined})
      setSelection(undefined)
      setMinimized(false)
      if (manual) return
      retry=intent.kind==='local'?{...request,expected:nodes[0]}:request
      const integration=remove.length?registry.get(plan.current)!.integration(nodes):undefined
      const input=convergenceInput(plan,refs,request.instruction??'',integration?.blocks)
      if (query) input.query=query
      input.context.push(...decisionContext(log,plan.ids,plan.anchor?.text??''))
      await check(review)
      ticket.signal.throwIfAborted()
      const {response}=await assist(input,ticket.signal)
      const answer=await completedAnswer(response)
      if (!ticket.current()) return
      await check(review)
      if (!ticket.current()) return
      // Do not pull focus away from someone writing in another node.
      setMinimized(!!document.querySelector('dialog[open], .paper:not([data-synth]) :is(input,textarea,[contenteditable=true]):focus'))
      const proposal=integration?integration.build(answer):{result:answer.trim()}
      setTask({...pending,review:{...review,...proposal}})
    } catch(e) {
      if (ticket.current()) {
        setTask(undefined)
        setFailure({message:describe(e),request:retry})
      }
    } finally { if(ticket.current()) ticket.finish() }
  }
  async function apply(data:ReviewData,value:string,title:string,body:JSONContent){
    await check(data)
    if (!live.current) return
    const {plan,refs}=data
    const target=registry.get(plan.current)!
    if (plan.range==='global') target.create(title,value,refs,body)
    else {
      commit(data,()=>target.write(plan.anchor?'replace':'rewrite',value,refs,plan.anchor,body))
      if (!plan.anchor) target.reveal()
    }
    finish(data.remove.length?'已写入草稿，'+data.remove.length+' 个来源节点可从「已删除节点」恢复':
      plan.range==='global'?'已创建新节点，原文保留':'已写入草稿，可用 Ctrl + Z 撤销')
  }
  function finish(message:string) {
    cancel()
    setInstruction('')
    setNotice(message)
  }
  const chosen:ConvergenceIntent={kind:'selection',ids:choices??[]}
  const review=task?.review && <Review data={task.review} minimized={minimized} minimize={()=>setMinimized(true)}
      reject={cancel} apply={apply} check={check} finish={finish}/>
  const controls=<>
    {task && (!task.review || minimized) && <div className="synth-bar progress-bar" role="status">
      {task.review?<><Icon name="compare"/>收束完成<button className="primary" onClick={()=>setMinimized(false)}>查看预览</button></>:
        <><span className="pulse-bars"><b/><b/><b/><b/><b/></span>
          正在{task.label} · {locked.size} 个节点
          <button onClick={cancel}>停止生成</button></>}
    </div>}
    {failure?<div className="synth-bar failure-bar">
      <span role="alert">{failure.message}</span>
      {failure.request && <>
        <button onClick={()=>void start({...failure.request!,manual:true})}>手写</button>
        <button className="primary" onClick={()=>void start(failure.request!)}>重试</button>
      </>}
      <button aria-label="关闭提示" onClick={()=>setFailure(undefined)}><Icon name="close"/></button>
    </div>:choices && <div className="synth-bar pick-bar" aria-label="选择收束节点">
      <strong title="点击节点切换选择，Esc 退出">已选 {choices.length} 个节点</strong>
      <input aria-label="收束要求" placeholder="补充要求（可选）" value={instruction} onChange={e=>setInstruction(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing && choices.length) {
          e.preventDefault()
          void start({intent:chosen,instruction})
        }}}/>
      <button title="管理已确认的决定" disabled={!choices.length} onClick={()=>void start({intent:chosen,manual:true,decisions:true})}>决策记录</button>
      <button disabled={!choices.length} onClick={()=>void start({intent:chosen,manual:true})}>手写</button>
      <button className="primary" disabled={!choices.length} onClick={()=>void start({intent:chosen,instruction})}>
        <Icon name="converge"/>{choices.length>1?'合成新节点':'整理本节点'}</button>
      <button aria-label="取消多选" onClick={()=>setSelection(undefined)}><Icon name="close"/></button>
    </div>}
    {notice && !choices && !task && <div role="status" className="toast">{notice}</div>}
  </>
  return {choices,locked,task,review,reviewing,controls,toggle,picker,start}
}
