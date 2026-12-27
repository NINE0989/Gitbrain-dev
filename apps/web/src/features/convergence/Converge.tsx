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
import {Compare,type Comparison,type CompareAction} from './Compare.tsx'
import {Review} from './Review.tsx'

export type ReviewData={
  plan:Plan; nodes:SnapshotNode[]; refs:SourceRef[]; log:RecordEntry[]
  appendTo?:string; explicit?:number[]
  base?:JSONContent;body?:JSONContent
  label:string; original:string; result:string; decisions:boolean
}
type Task={plan:Plan; label:string; compared?:boolean; review?:ReviewData}
type Request={comparison?:Comparison;intent:ConvergenceIntent;instruction?:string;query?:DraftQuery;manual?:boolean;decisions?:boolean;expected?:SnapshotNode}
const describe=(e:unknown)=>e instanceof Error && !(e instanceof TypeError)?e.message:'操作失败，请检查网络和本地存储。'

// The canvas owns each request. Switching the active editor, folding or dismissing
// a popover must not cancel it or redirect the result to a different document.
export function useConvergence(layout:ConvergenceLink[]) {
  const topic=useContext(TopicContext)
  const registry=useContext(Surfaces)
  const assist=useAssist()
  const [slot]=useState(generationSlot)
  const [selection,setSelection]=useState<string[]>()
  const [comparison,setComparison]=useState<Comparison>()
  const [comparing,setComparing]=useState(false)
  const [pickingComparison,setPickingComparison]=useState(false)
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
  function compare(ids:string[]) {
    if (ids.length<2) {
      setPickingComparison(true)
      setSelection(ids)
      return
    }
    try {
      const nodes=snapshots(registry,ids)
      setFailure(undefined)
      setComparison(previous=>previous && JSON.stringify(previous.nodes)===JSON.stringify(nodes)
        ?previous:{nodes,judgment:'',excerpts:[]})
      setComparing(true)
    } catch(e) {setFailure({message:describe(e)})}
  }
  function proceed(action:CompareAction) {
    if (!comparison) return
    setComparing(false)
    void start({intent:{kind:'selection',ids:comparison.nodes.map(n=>n.id)},comparison,
      manual:action!=='generate',decisions:action==='decision',instruction:comparison.judgment})
  }
  function toggle(id:string) {
    if (task) return
    setFailure(undefined)
    setSelection(choices?.includes(id)?choices.filter(x=>x!==id):[...(choices??[]),id])
  }
  function pickGroup(ids:string[]) {
    setFailure(undefined)
    setPickingComparison(false)
    setSelection(ids)
  }
  function picker(id:string) {
    if (task) {
      if (minimized) setMinimized(false)
      else registry.get(task.plan.current)?.reveal()
      return
    }
    setFailure(undefined)
    setPickingComparison(false)
    setSelection(choices?undefined:[id])
  }
  useEffect(()=>{
    if (!selection) return
    function escape(event:KeyboardEvent) {
      if (event.key==='Escape' && !event.isComposing && !document.querySelector('dialog[open],.assist')) {
        setPickingComparison(false)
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
    setPickingComparison(false)
    setFailure(undefined)
    setNotice('')
    const ticket=slot.begin()
    let retry:Request|undefined
    try {
      const plan=planFor(layout,intent)
      const comparison=request.comparison
      // Limit reads and locks to participating columns. Keep the global
      // destination even when only one column contributes material.
      const included=comparison?.nodes.filter(n=>!comparison.omitted?.includes(n.id) && n.markdown.trim())
      if (included) {
        if (!included.length) throw Error('请至少保留一栏参与整理。')
        plan.ids=included.map(node=>node.id)
        plan.current=plan.ids[0]!
      }
      const nodes=snapshots(registry,plan.ids)
      // A retry may occur after unlocking and editing. Never send stale local
      // passages, selections or an old answer quote with a new document.
      if (request.expected && JSON.stringify(request.expected)!==JSON.stringify(nodes[0]))
        throw Error('原文或分支已变化，请重新划选。')
      const log=ledger(topic)
      if (included && JSON.stringify(nodes)!==JSON.stringify(included))
        throw Error('比较期间正文已变化，请重新选择材料。')
      const materials=collect(nodes,plan)
      const refs=comparison?materials.flatMap(ref=>{
        const selected=comparison.excerpts.filter(r=>r.node===ref.node)
        return selected.length?selected:[ref]
      }):materials
      if(!refs.length) throw Error('请至少保留一栏参与整理。')
      const appendTo=decisions?undefined:comparison?.destination
      if (appendTo) {
        if (!plan.ids.includes(appendTo)) {
          plan.ids.push(appendTo)
          nodes.push(...snapshots(registry,[appendTo]))
        }
        plan.current=appendTo
      }
      if (intent.kind==='local' && intent.quote)
        refs.push({node:intent.id,label:'回答中的指定片段',text:intent.quote,revision:nodes[0]!.revision})
      const targetTitle=appendTo && registry.get(appendTo)?.read().title
      const label=appendTo?'追加到「'+(targetTitle||'未命名文稿')+'」':
        intent.kind==='absorb'?'吸纳':intent.kind==='merge'?'归并':plan.range==='local'?'局部收束':
        plan.range==='global'?'合成新节点':'整理本节点'
      const original=plan.range==='global'?'':plan.anchor?.text??nodes[0]!.markdown
      const base=plan.range!=='global'?registry.get(plan.current)!.body(plan.anchor):undefined
      let result=decisions?'':original
      if (comparison && manual) {
        result=comparison.judgment.trim()
        if (!result && !decisions) result=refs.map(ref=>ref.text).join('\n\n')
      }
      const review:ReviewData={plan,base,nodes,log,refs,label,original,result,decisions:!!decisions,
        appendTo,explicit:manual && comparison ? refs.flatMap((ref,i)=>comparison.excerpts.includes(ref)?[i]:[]) : undefined}
      const pending={plan,label,compared:!!comparison}
      setTask({...pending,review:manual?review:undefined})
      setSelection(undefined)
      setMinimized(false)
      if (manual) return
      retry=intent.kind==='local'?{...request,expected:nodes[0]}:request
      const integration=intent.kind==='merge'||intent.kind==='absorb'
        ?registry.get(plan.current)!.integration(nodes):undefined
      const input=convergenceInput(plan,refs,request.instruction??'',integration?.blocks)
      if (query) input.query=query
      input.context.push(...decisionContext(log,included?.map(n=>n.id)??plan.ids,plan.anchor?.text??''))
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
    if (data.appendTo) {
      target.write('append',value,refs,undefined,body,data.explicit)
      target.reveal()
    } else if (plan.range==='global') target.create(title,value,refs,body,data.explicit)
    else {
      target.write(plan.anchor?'replace':'rewrite',value,refs,plan.anchor,body)
      if (!plan.anchor) target.reveal()
    }
    finish(data.appendTo?'已追加到草稿，保留了全部来源节点':plan.range==='global'?'已创建新节点，原文保留':
      plan.ids.length>1?'已更新草稿，保留了全部来源节点':'已写入草稿，可用 Ctrl + Z 撤销')
  }
  function finish(message:string) {
    cancel()
    setComparison(undefined)
    setInstruction('')
    setNotice(message)
  }
  const chosen:ConvergenceIntent={kind:'selection',ids:choices??[]}
  const review=task?.review && <Review data={task.review} minimized={minimized} minimize={()=>setMinimized(true)}
      reject={()=>{cancel();if (task.compared) setComparing(true)}} apply={apply} check={check} finish={finish}/>
  const controls=<>
    {comparing && comparison && <Compare value={comparison} change={setComparison}
      destinations={layout.filter(node=>!node.deleted).map(node=>({id:node.id,title:registry.get(node.id)?.read().title||'未命名文稿'}))}
      close={()=>{
        setComparing(false)
        if (pickingComparison) {setSelection(undefined);setPickingComparison(false)}
      }} proceed={proceed}/>}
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
    </div>:choices && pickingComparison?<div className="synth-bar compare-pick">
      <strong>{choices.length<2?'请选择至少两个节点':'已选 '+choices.length+' 个节点'}</strong>
      <button className="primary" disabled={choices.length<2} onClick={()=>compare(choices)}>
        <Icon name="compare"/>并排阅读</button>
      <button aria-label="取消比较" onClick={()=>{setSelection(undefined);setPickingComparison(false)}}><Icon name="close"/></button>
    </div>:choices && <div className="synth-bar pick-bar" aria-label="选择收束节点">
      <strong title="点击节点切换选择，Esc 退出">已选 {choices.length} 个节点</strong>
      <input aria-label="收束要求" placeholder="补充要求（可选）" value={instruction} onChange={e=>setInstruction(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing && choices.length) {
          e.preventDefault()
          void start({intent:chosen,instruction})
        }}}/>
      {choices.length>=2 && <button title="按住 Ctrl / ⌘ 点击节点可选择或取消选择" onClick={()=>compare(choices)}><Icon name="compare"/>并排阅读</button>}
      <button title="管理已确认的决定" disabled={!choices.length} onClick={()=>void start({intent:chosen,manual:true,decisions:true})}>决策记录</button>
      <button disabled={!choices.length} onClick={()=>void start({intent:chosen,manual:true})}>手写</button>
      <button className="primary" disabled={!choices.length} onClick={()=>void start({intent:chosen,instruction})}>
        <Icon name="converge"/>{choices.length>1?'合成新节点':'整理本节点'}</button>
      <button aria-label="取消多选" onClick={()=>setSelection(undefined)}><Icon name="close"/></button>
    </div>}
    {notice && !choices && !task && <div role="status" className="toast">{notice}</div>}
  </>
  return {canCompare:layout.filter(n=>!n.deleted).length>1,compare,choices,locked,task,review,reviewing,controls,toggle,picker,pickGroup,start}
}
