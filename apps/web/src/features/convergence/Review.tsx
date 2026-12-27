import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import type {JSONContent} from '@tiptap/react'
import {currentEntries,ranges,type RecordEntry} from '@gitbrain/runtime'
import {TopicContext} from '../intelligence/client.ts'
import {DiffEditor,type Result} from './DiffEditor.tsx'
import {Icon} from '../../icons.tsx'
import {useDecisionHints} from './hints.ts'
import {record} from './ledger.ts'
import type {ReviewData} from './Converge.tsx'

type Props={
  data:ReviewData;minimized:boolean;minimize:()=>void;reject:()=>void
  apply:(data:ReviewData,value:string,title:string,body:JSONContent)=>Promise<void>
  check:(data:ReviewData)=>Promise<void>;finish:(message:string)=>void
}

export function Review({data,minimized,minimize,reject,apply,check,finish}:Props) {
  const topic=useContext(TopicContext)
  const {nodes,plan,label,original,refs}=data
  const isNew=plan.range==='global' && !data.appendTo
  const target=nodes[0]!.title||'未命名文稿'
  const [title,setTitle]=useState('整理 · '+target)
  const [result,setResult]=useState<Result>()
  const value=result?.value??data.result
  const [step,setStep]=useState(1)
  const steps=result?.steps??0
  const region=useRef<HTMLDivElement>(null)
  const [formatted,setFormatted]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [log,setLog]=useState(data.log)
  const [decisions,setDecisions]=useState(data.decisions)
  const [decision,setDecision]=useState(data.result)
  const [reason,setReason]=useState('')
  const [replaces,setReplaces]=useState('')
  const [withdraw,setWithdraw]=useState('')
  const entries=currentEntries(log)
  const active=entries.filter(x=>x.status==='active')
  const candidates=useDecisionHints(decisions?decision:'',log)
  const blocked=decisions?!decision.trim() || !reason.trim():!result || !value.trim() || result.unchanged

  async function save(retire?:RecordEntry) {
    if (busy || (!retire && blocked)) return
    setBusy(true)
    setError('')
    try {
      if (!decisions) {
        if (result) await apply({...data,log},value.trim(),title.trim()||'画布整理',result.body)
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
  useLayoutEffect(()=>{
    const root=region.current
    const tools=root?.querySelector<HTMLElement>('.review-tools')
    if (!root || !tools || minimized) return
    // The board pans by transforms, so native sticky positioning only works
    // in the solo reader. Pin the tools inside this review, in canvas units.
    const pin=()=>{
      const box=root.getBoundingClientRect()
      const scale=box.width/root.offsetWidth
      if (!scale || root.closest('.solo')) {tools.style.transform='';return}
      const top=root.closest('.board')!.getBoundingClientRect().top
      const shift=Math.max(0,Math.min((top-box.top)/scale,root.offsetHeight-tools.offsetHeight))
      tools.style.transform='translateY('+shift+'px)'
    }
    const observer=new ResizeObserver(pin)
    observer.observe(root)
    window.addEventListener('gitbrain:camera',pin)
    pin()
    return ()=>{observer.disconnect();window.removeEventListener('gitbrain:camera',pin)}
  },[minimized])
  // Jump to a distant first change once. Never interrupt reading or typing
  // when local edits cause the diff to be recomputed.
  const ready=!!result
  useEffect(()=>{
    if (!ready || minimized || decisions) return
    const frame=requestAnimationFrame(()=>{
      const first=region.current?.querySelector<HTMLElement>('[data-step="1"]')
      if (first && first.getBoundingClientRect().top>innerHeight-100) jump(0)
    })
    return ()=>cancelAnimationFrame(frame)
  },[ready,minimized,decisions])
  function jump(delta:number) {
    if (!steps) return
    const next=delta?(Math.min(steps,step)-1+delta+steps)%steps+1:1
    const el=region.current?.querySelector<HTMLElement>('[data-step="'+next+'"]')
    if (!el) return
    setStep(next)
    const top=el.getBoundingClientRect().top
    if (el.closest('.solo')) el.closest('main')?.scrollBy(0,top-180)
    else el.dispatchEvent(new CustomEvent('gitbrain:reveal',{bubbles:true,detail:{top,align:true}}))
  }
  return <div ref={region} hidden={minimized} role="region" aria-label={decisions?'决策记录':'收束预览'} className={plan.anchor?'review local-review':'review'}>
      <div className="review-tools">
        <div className="review-caption">
          <div className="review-target"><Icon name="converge"/>{decisions?'决策记录':label}{isNew && <span>{nodes.length} 个节点</span>}</div>
          {!decisions && <button onClick={()=>setFormatted(!formatted)}><Icon name={formatted?'compare':'page'}/>
            {formatted?'返回差异':'预览排版'}</button>}
          <div className="line">
            {!data.decisions && <button disabled={busy || (!decisions && !value.trim())} onClick={()=>{
              if (!decisions) setDecision(value)
              setDecisions(!decisions);setError('')
            }}>{decisions?'返回差异':'记为决策'}</button>}
            <button className="reject" onClick={reject} disabled={busy}>{decisions?'取消':'拒绝'}</button>
            <button className="primary" disabled={busy || blocked} onClick={()=>void save()}>
              <Icon name="check" size={16}/>{decisions?replaces?'确认替代':'确认决策':isNew?'接受并新建':data.appendTo?'确认追加':'接受'}
            </button>
          </div>
          <button disabled={busy} onClick={close} aria-label={data.decisions?'关闭决策记录':'暂时收起预览'}><Icon name="down"/></button>
        </div>
        {!decisions && <div className="review-key">
          {!formatted && steps>0 && <small className="diff-help">点 <b className="added">＋</b>{original && <> <b className="removed">−</b></>} 切换改动</small>}
          {!formatted && steps===1 && <button className="first-change" onClick={()=>jump(0)}>定位改动</button>}
          {!formatted && steps>1 && <div className="change-nav">
            <button aria-label="上一处改动" onClick={()=>jump(-1)}><Icon name="down" size={16}/></button>
            <small>{Math.min(steps,step)} / {steps}</small>
            <button aria-label="下一处改动" onClick={()=>jump(1)}><Icon name="down" size={16}/></button>
          </div>}
          {!!result?.off && <small>已停用 {result.off} 项</small>}
          {result?.unchanged && <small>正文无改动</small>}
          {!isNew && !data.appendTo && nodes.length>1 && <small className="source-note">接受后保留 {nodes.length-1} 个来源节点</small>}
        </div>}
        {error && <p role="alert">{error}</p>}
      </div>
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
      </fieldset>:null}
      {!data.decisions && <div className="review-content" hidden={decisions}>
        {isNew && <input aria-label="新节点标题" value={title} onChange={e=>setTitle(e.target.value)} placeholder="新节点标题"/>}
        <div className="review-work" inert={busy}>
          <DiffEditor data={data} formatted={formatted} change={setResult}/>
        </div>
        <details className="review-sources"><summary>来源 · {refs.length} 份材料</summary>
          {refs.map((s,i)=><div key={i}><strong>{s.label}</strong><pre>{s.text}</pre></div>)}
        </details>
      </div>}
    </div>
}
