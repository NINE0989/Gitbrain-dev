import {lazy,Suspense,useContext,useEffect,useState} from 'react'
import {currentEntries,ranges,type RecordEntry} from '@gitbrain/runtime'
import {TopicContext} from '../intelligence/client.ts'
import {Answer} from '../document/Answer.tsx'
import {Icon} from '../../icons.tsx'
import {useDecisionHints} from './hints.ts'
import {record} from './ledger.ts'
import type {ReviewData} from './Converge.tsx'

const DiffEditor=lazy(()=>import('./DiffEditor.tsx'))

type Props={
  data:ReviewData;minimized:boolean;minimize:()=>void;reject:()=>void
  apply:(data:ReviewData,value:string,title:string)=>Promise<void>
  check:(data:ReviewData)=>Promise<void>;finish:(message:string)=>void
}

export function Review({data,minimized,minimize,reject,apply,check,finish}:Props) {
  const topic=useContext(TopicContext)
  const {nodes,plan,label,original,refs}=data
  const isNew=plan.range==='global'
  const target=nodes[0]!.title||'未命名文稿'
  const [title,setTitle]=useState('整理 · '+target)
  const [value,setValue]=useState(data.result)
  const [formatted,setFormatted]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [log,setLog]=useState(data.log)
  const [decisions,setDecisions]=useState(data.decisions)
  const [decision,setDecision]=useState(data.decisions?'':data.result)
  const [reason,setReason]=useState('')
  const [replaces,setReplaces]=useState('')
  const [withdraw,setWithdraw]=useState('')
  const entries=currentEntries(log)
  const active=entries.filter(x=>x.status==='active')
  const candidates=useDecisionHints(decisions?decision:'',log)
  const unchanged=value.trim()===original.trim()
  const blocked=decisions?!decision.trim() || !reason.trim():!value.trim() || unchanged

  async function save(retire?:RecordEntry) {
    if (busy || (!retire && blocked)) return
    setBusy(true)
    setError('')
    try {
      if (!decisions) {
        await apply({...data,log},value.trim(),title.trim()||'画布整理')
        return
      }
      await check({...data,log})
      if (retire) {
        setLog(await record({...retire,status:'withdrawn',timestamp:Date.now(),revision:retire.revision+1},log))
        setWithdraw('');setReplaces('')
        return
      }
      const old=active.find(item=>item.id===replaces)
      await record({documentId:topic,id:old?.id??crypto.randomUUID(),node:plan.current,
        scope:plan.range,quote:plan.anchor?.text,status:'active',reason:reason.trim(),
        sources:refs,value:decision.trim(),revision:(old?.revision??0)+1,timestamp:Date.now()},log)
      finish('已记录决策，正文未改动')
    } catch(e) {
      setError(e instanceof Error && !(e instanceof TypeError)?e.message:'写入失败，请检查本地存储。')
    } finally {setBusy(false)}
  }
  function close(){
    if (!busy) data.decisions?reject():minimize()
  }
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if (e.key==='Escape' && !e.isComposing && !minimized && !document.querySelector('dialog[open],.assist')) close()
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  if (minimized) return null
  return <div role="region" aria-label={decisions?'决策记录':'收束预览'} className={plan.anchor?'review local-review':'review'}>
      <div className="review-caption">
        <div className="review-target"><Icon name="converge"/>{decisions?'决策记录':label}{isNew && <span>{nodes.length} 个节点</span>}</div>
        {!decisions && <button onClick={()=>setFormatted(!formatted)}><Icon name={formatted?'compare':'page'}/>
          {formatted?'返回差异':'预览排版'}</button>}
        <div className="line">
          {!data.decisions && <button disabled={busy} onClick={()=>{
            if (!decisions) setDecision(value)
            setDecisions(!decisions);setError('')
          }}>{decisions?'返回差异':'记为决策'}</button>}
          <button className="reject" onClick={reject} disabled={busy}>{decisions?'取消':'拒绝'}</button>
          <button className="primary" disabled={busy || blocked} onClick={()=>void save()}>
            <Icon name="check" size={16}/>{decisions?replaces?'确认替代':'确认决策':isNew?'接受并新建':'接受'}
          </button>
        </div>
        <button disabled={busy} onClick={close} aria-label={data.decisions?'关闭决策记录':'暂时收起预览'}><Icon name="down"/></button>
      </div>
      {!decisions && data.remove.length>0 && <small>接受后，{data.remove.length} 个来源节点将移入「已删除节点」。</small>}
      {error && <p role="alert">{error}</p>}
      {decisions?<fieldset disabled={busy} className="decision-edit">
        <p>{plan.range==='global'?'适用于整个话题':plan.anchor?'适用于原选区':'适用于目标节点'}，只更新决策记录，正文不变。</p>
        <textarea aria-label="决定内容" rows={3} value={decision} onChange={e=>setDecision(e.target.value)} placeholder="写下要保留的决定"/>
        <textarea aria-label="决策理由" rows={2} value={reason} onChange={e=>setReason(e.target.value)} placeholder="说明为什么这样决定"/>
        {!!candidates.length && <details open><summary>有 {candidates.length} 项相关决策，请核对有无冲突</summary>
          {candidates.map(x=><p key={x.id}>{ranges[x.scope]} · {x.value.slice(0,120)}</p>)}
        </details>}
        {!!active.length && <select aria-label="修订决策" value={replaces} onChange={e=>setReplaces(e.target.value)}>
          <option value="">新增决定</option>
          {active.map(x=><option value={x.id} key={x.id}>替代 · {ranges[x.scope]} · {x.value.slice(0,54)}</option>)}
        </select>}
        <details className="synth-history" open={data.decisions && entries.length>0}>
          <summary>决策记录 · {active.length} 项生效</summary>
          {entries.map(entry=><div key={entry.id}>
            <small>{ranges[entry.scope]} · v{entry.revision} · {entry.status==='active'?'生效中':'已撤回'}</small>
            <p>{entry.value}</p><small>理由　{entry.reason}</small>
            <details><summary>来源与修订记录</summary>
              {log.filter(x=>x.id===entry.id).map(x=><p key={x.revision}>v{x.revision}　{x.status==='withdrawn'?'已撤回':x.value} · {x.reason}<br/>
                {x.sources.map(s=>s.label).join('、')}</p>)}
            </details>
            {entry.status==='active' && <button onClick={()=>withdraw===entry.id?
              void save(entry):setWithdraw(entry.id)}>{withdraw===entry.id?'确认撤回':'撤回决策'}</button>}
          </div>)}
        </details>
      </fieldset>:<>
        {isNew && <input aria-label="新节点标题" value={title} onChange={e=>setTitle(e.target.value)} placeholder="新节点标题"/>}
        <div hidden={formatted} className="review-work" inert={busy}>
          <Suspense fallback={<p>正在加载对比编辑器…</p>}>
            <DiffEditor original={original} initial={value} change={setValue}/>
          </Suspense>
        </div>
        {formatted && <div className="synth-rendered"><Answer value={value}/></div>}
        <details className="review-sources"><summary>来源 · {refs.length} 份材料</summary>
          {refs.map((s,i)=><div key={i}><strong>{s.label}</strong><pre>{s.text}</pre></div>)}
        </details>
      </>}
    </div>
}
