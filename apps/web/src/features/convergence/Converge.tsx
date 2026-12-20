import {useContext, useEffect, useMemo, useRef, useState} from 'react'
import {
  collect, completedAnswer, convergenceInput, currentEntries, decisionContext, generationSlot, goals,
  openBranches, prompts, ranges, type Anchor, type DraftQuery, type Goal, type Plan,
  type RangeKind, type RecordEntry, type SourceRef
} from '@gitbrain/runtime'
import {Overlay} from '../document/Panels.tsx'
import {Answer} from '../document/Answer.tsx'
import {TopicContext, useAssist} from '../intelligence/client.ts'
import {checkLedger, ledger, record} from './ledger.ts'
import {snapshots, Surfaces, verify, type Destination} from './surfaces.ts'
import {useDecisionHints} from './hints.ts'
import {Icon} from '../../icons.tsx'

type Props={
  current:string; anchor?:Anchor; close:()=>void; notify:(message:string)=>void
  localQuery:(anchor:Anchor)=>DraftQuery
  create:(title:string,markdown:string,refs:SourceRef[],anchor?:Anchor)=>void
}

export function Converge({current,anchor,localQuery,close,notify,create}:Props) {
  const topic=useContext(TopicContext)
  const registry=useContext(Surfaces)
  const [nodes]=useState(()=>snapshots(registry))
  const [initial]=useState(()=>{try{return ledger(topic)}catch{return null}})
  const [log,setLog]=useState(initial??[])
  const [plan,setPlan]=useState<Plan>({range:anchor?'local':'node',current,ids:nodes.filter(n=>!n.locked).map(n=>n.id),
    goal:'knowledge',anchor,includeThreads:true})
  const {range,goal,includeThreads,ids}=plan
  const [dest,setDest]=useState<Destination>(anchor?'append':'new')
  const [input,setInput]=useState('')
  const [value,setValue]=useState('')
  const [reason,setReason]=useState('')
  const [title,setTitle]=useState('')
  const review=useRef<HTMLDivElement>(null)
  const [replaces,setReplaces]=useState('')
  const [error,setError]=useState('')
  const [preview,setPreview]=useState(false)
  const [busy,setBusy]=useState<'generate'|'apply'>()
  const [slot]=useState(generationSlot)
  const [withdraw,setWithdraw]=useState('')
  const alive=useRef(true)
  const assist=useAssist()
  const node=nodes.find(n=>n.id===current)!
  const parent=nodes.find(n=>n.id===node.parent)
  const origin=parent && openBranches(parent.branches).find(b=>b.id===node.origin)
  const local=range==='local'
  const decision=goal==='decision'
  const entries=currentEntries(log)
  const active=entries.filter(x=>x.status==='active')
  const chosen=range==='global'?ids:[current]
  const refs=useMemo(()=>{try{return collect(nodes,plan)}catch{return []}},[nodes,plan])
  const candidates=useDecisionHints(decision?value:'',log)
  const defaultTitle=goals[goal]+' · '+(local?anchor!.text.slice(0,32):range==='node'?node.title:'画布整理')
  const destinations:Partial<Record<Destination,string>>=local
    ? {append:'追加到段后',replace:'替换原选区',new:'新建节点'}
    : range==='node'?{new:'新建节点',append:'追加到本节点',rewrite:'替换本节点正文',
        ...(origin && !parent?.locked?{parent:'替换父节点原选区'}:{})}
      : {new:'新建节点',append:'追加到当前节点'}
  const target=dest==='parent'?parent!:node
  const targetAnchor=dest==='parent' && origin ?
    {text:origin.text,from:origin.from,to:origin.to,branch:origin.id} : local?anchor:undefined
  useEffect(()=>()=>{alive.current=false;slot.cancel()},[slot])
  function cancel(){
    slot.cancel()
    setBusy(undefined)
  }
  function change(patch:Partial<Plan>) {
    if ((value.trim() || reason.trim()) && !confirm('更换范围或目标会清空当前预览，继续吗？')) return
    cancel()
    setPlan({...plan,...patch})
    setValue('');setError('');setReason('');setTitle('');setReplaces('');setPreview(false)
    setDest((patch.range??range)==='local'?(patch.goal??goal)==='draft'?'replace':'append':'new')
  }
  function report(err:unknown) {
    setError(err instanceof Error && !(err instanceof TypeError) ? err.message:'操作失败，请检查网络或本地存储。')
  }
  async function check() {
    if (!initial) throw Error('决策记录不可用，请检查浏览器存储。')
    await verify(registry,nodes,[...chosen,current,target.id])
    checkLedger(topic,log)
  }
  async function generate() {
    const ticket=slot.begin()
    setBusy('generate')
    setError('')
    try {
      const request=convergenceInput(plan,collect(nodes,plan),input)
      if (local) request.query=localQuery(anchor!)
      request.context.push(...decisionContext(log,chosen,local?anchor!.text:''))
      if (!decision && dest==='parent') request.context.push({label:'父节点原选区',text:origin!.text})
      await check()
      ticket.signal.throwIfAborted()
      const result=await completedAnswer((await assist(request,ticket.signal)).response)
      await check()
      if (!ticket.current()) return
      setValue(result);setPreview(true)
      requestAnimationFrame(()=>review.current?.scrollIntoView({block:'nearest'}))
    } catch(err) {if(ticket.current()) report(err)}
    finally {if (ticket.current()){ticket.finish();setBusy(undefined)}}
  }
  async function apply() {
    if (!value.trim() || busy) return
    setBusy('apply')
    setError('')
    try {
      const materials=collect(nodes,plan)
      await check()
      if (!alive.current) return
      const output=value.trim()
      if (decision) {
        const old=active.find(item=>item.id===replaces)
        await record({documentId:topic,id:old?.id??crypto.randomUUID(),node:current,
          scope:range,quote:local?anchor!.text:undefined,status:'active',reason:reason.trim(),
          sources:materials,value:output,revision:(old?.revision??0)+1,timestamp:Date.now()},log)
        notify('决策已记录，可在收束中修订或撤回')
      } else if (dest==='new') {
        create(title.trim()||defaultTitle,output,materials,local?anchor:undefined)
      } else {
        const destination=registry.get(target.id)!
        destination.write(dest,output,materials,targetAnchor)
        if (target.id!==current) destination.reveal()
        notify('已写入草稿，可用 Ctrl + Z 撤销')
      }
      close()
    } catch(err){ report(err);setBusy(undefined) }
  }
  async function retire(entry:RecordEntry) {
    setBusy('apply')
    try {
      const next=await record({...entry,status:'withdrawn',timestamp:Date.now(),revision:entry.revision+1},log)
      setLog(next);setWithdraw('');setReplaces('')
    } catch(err){report(err)} finally {setBusy(undefined)}
  }
  return <Overlay name="收束" close={()=>{if(busy!=='apply'){cancel();close()}}}>
    <div className="convergence">
      <div className="synth-options">
        <fieldset disabled={!!busy}>
          <legend>整理范围</legend>
          <div className="synth-switch">{(Object.keys(ranges) as RangeKind[]).map(k=>
            <button key={k} disabled={k==='local' && !anchor} title={k==='local' && !anchor?'请先在正文划词':''}
              aria-pressed={k===range} onClick={()=>{if(k!==range)change({range:k})}}>{ranges[k]}</button>)}</div>
          {range==='global'?<div className="synth-nodes">
            {nodes.map(n=><label key={n.id}>
              <input type="checkbox" disabled={n.locked} checked={ids.includes(n.id)}
                onChange={()=>change({ids:ids.includes(n.id)?ids.filter(id=>id!==n.id):[...ids,n.id]})}/>
              {n.title||'未命名文稿'}{n.locked?'（暂不可用）':''}
            </label>)}
          </div>:<p className="synth-quote">{local?anchor!.text:node.title||'未命名文稿'}</p>}
          {nodes.some(n=>chosen.includes(n.id) && openBranches(n.branches).some(b=>!local || b.id===anchor?.branch)) &&
            <label><input type="checkbox" checked={includeThreads} onChange={()=>change({includeThreads:!includeThreads})}/>
              {local?'纳入截至本轮的问答':'纳入未合并分支'}</label>}
          <details className="synth-refs">
            <summary>查看材料 · {refs.length}</summary>
            {refs.map((s,i)=><div key={i}><strong>{s.label}</strong><pre>{s.text}</pre></div>)}
          </details>
        </fieldset>
        <fieldset disabled={!!busy}>
          <legend>整理目标</legend>
          <div className="synth-switch">{(Object.keys(goals) as Goal[]).map(k=>
            <button key={k} aria-pressed={k===goal} onClick={()=>{if(k!==goal)change({goal:k})}}>{goals[k]}</button>)}</div>
          <p>{prompts[goal]}</p>
          <textarea rows={2} aria-label="收束要求" value={input} onChange={e=>setInput(e.target.value)}
            placeholder="补充要求，可选"/>
        </fieldset>
        {busy==='generate'?<button className="outline" onClick={cancel}>停止生成</button>:
          <button onClick={generate} className="primary" disabled={!!busy || !refs.length}><Icon name="spark"/>生成预览</button>}
      </div>
      <div className="synth-review" ref={review}>
        <div className="line">
          <strong>{decision?'决定内容':'整理结果'}</strong>
          <button disabled={!value || !!busy} onClick={()=>setPreview(!preview)}>{preview?'编辑结果':'预览排版'}</button>
        </div>
        {busy==='generate'?<div role="status" className="synth-loading"><Icon name="spark"/>正在整理 {refs.length} 份材料…</div>:
          preview?<div className="synth-rendered"><Answer value={value}/></div>:
          <textarea className="synth-edit" rows={7} aria-label="收束结果" value={value} disabled={!!busy}
            onChange={e=>setValue(e.target.value)} placeholder="生成后可在这里修改，也可以直接写下你的结论。"/>}
        {decision?<fieldset disabled={!!busy}>
          <textarea aria-label="决策理由" rows={2} value={reason} onChange={e=>setReason(e.target.value)} placeholder="记录作出决定的理由（必填）"/>
          {candidates.length>0 && <details open className="synth-refs">
            <summary>有 {candidates.length} 项相关决策，请核对有无冲突</summary>
            {candidates.map(x=><p key={x.id}>{ranges[x.scope]} · {x.value.slice(0,120)}</p>)}
          </details>}
          {!!active.length && <select aria-label="修订决策" value={replaces} onChange={e=>setReplaces(e.target.value)}>
            <option value="">新增决定</option>
            {active.map(x=><option value={x.id} key={x.id}>替代 · {ranges[x.scope]} · {x.value.slice(0,54)}</option>)}
          </select>}
          <p>{range==='global'?'适用于整个话题':local?'适用于这处选文':'适用于本节点'}，确认后用于后续提问。</p>
        </fieldset>:<fieldset disabled={!!busy}>
          <label>写入位置<select aria-label="写入位置" value={dest} onChange={e=>setDest(e.target.value as Destination)}>
            {Object.entries(destinations).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select></label>
          {dest==='new'?<input aria-label="新节点标题" placeholder={defaultTitle} value={title} onChange={e=>setTitle(e.target.value)}/>:
            dest!=='append'?<details className="synth-refs" open><summary>即将替换的原文</summary>
              <pre>{targetAnchor?.text??node.markdown}</pre></details>:null}
        </fieldset>}
        {!!entries.length && <details className="synth-history"><summary>决策记录 · {active.length} 项生效</summary>
          {entries.map(entry=><div key={entry.id}>
            <small>{ranges[entry.scope]} · v{entry.revision} · {entry.status==='active'?'生效中':'已撤回'}</small>
            <p>{entry.value}</p><small>理由　{entry.reason}</small>
            <details><summary>来源与修订记录</summary>
              {log.filter(x=>x.id===entry.id).map(x=><p key={x.revision}>v{x.revision}　{x.status==='withdrawn'?'已撤回':x.value} · {x.reason}<br/>
                {x.sources.map(s=>s.label).join('、')}</p>)}
            </details>
            {entry.status==='active' && <button disabled={!!busy} onClick={()=>withdraw===entry.id?
              void retire(entry):setWithdraw(entry.id)}>{withdraw===entry.id?'确认撤回':'撤回决策'}</button>}
          </div>)}
        </details>}
      </div>
      <div className="synth-end line">
        {error?<p role="alert">{error}</p>:<small>{!refs.length?'请先选择有效材料。':decision?'仅在确认后更新决策记录。':dest==='new'?'保留原节点和分支。':'确认后写入草稿，可撤销。'}</small>}
        <button className="primary" disabled={!!busy || !refs.length || !value.trim() || (decision && !reason.trim())}
          onClick={apply}>{decision?replaces?'确认替代':'确认决策':dest==='new'?'创建节点':'确认写入'}</button>
      </div>
    </div>
  </Overlay>
}
