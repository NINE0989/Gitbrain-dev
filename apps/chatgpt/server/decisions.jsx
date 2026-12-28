import {useEffect,useRef,useState} from 'react'
import {currentEntries,reviewCandidates} from '../../../packages/runtime/src/convergence.ts'
import {Icon} from '../../web/src/icons.tsx'

export function Decisions({log,nodes,title,initial,save,close}){
  const dialog=useRef(null)
  const [value,setValue]=useState(initial)
  const [reason,setReason]=useState('')
  const [editing,setEditing]=useState('')
  const [retire,setRetire]=useState('')
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const entries=currentEntries(log)
  const active=entries.filter(e=>e.status==='active')
  const prior=active.find(e=>e.id===editing)
  const hits=value.trim()?reviewCandidates(value,log).filter(e=>e.id!==editing):[]
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  function edit(item){
    setValue(item.value)
    setReason(item.reason)
    setEditing(item.id)
    setRetire('')
    setError('')
  }
  async function submit(withdraw){
    if(saving)return
    setSaving(true)
    try{
      const patch=withdraw?{decision:withdraw,withdraw:true}:{decision:editing||undefined,value:value.trim(),reason:reason.trim()}
      await save({...patch,nodes,logSize:log.length})
      close()
    }catch(e){setError(e.message)}
    finally{setSaving(false)}
  }
  return <dialog ref={dialog} aria-label="决策记录" className="decision-window" onCancel={e=>{e.preventDefault();if(!saving)close()}}>
    <div className="review-caption"><strong>决策记录</strong>
      <button aria-label="关闭决策记录" disabled={saving} onClick={close}><Icon name="close"/></button></div>
    <small>{prior?'修订 · 保留原来源':nodes.length>1?'整个话题':'当前节点'} · {prior?prior.sources.map(s=>s.label).join('、'):nodes.map(title).join('、')}。仅记录决定，不修改正文。</small>
    <fieldset disabled={saving} className="decision-edit">
      <textarea aria-label="决定内容" placeholder="写下要保留的决定" rows={3} maxLength={32000} value={value} onChange={e=>setValue(e.target.value)}/>
      <textarea aria-label="决策理由" placeholder="说明为什么这样决定" rows={2} maxLength={32000} value={reason} onChange={e=>setReason(e.target.value)}/>
      {!!hits.length&&<details><summary>有 {hits.length} 项相关决策，请核对有无冲突</summary>{hits.map(x=><p key={x.id}>{x.value.slice(0,120)}</p>)}</details>}
      <div className="line">{editing&&<button onClick={()=>edit({id:'',value:initial,reason:''})}>取消修订</button>}
        <button className="primary" disabled={!value.trim()||!reason.trim()} onClick={()=>submit()}>{editing?'确认修订':'确认决策'}</button>
      </div>
      {error&&<p role="alert">{error}</p>}
      <strong>已生效 · {active.length}</strong>
      {entries.map(entry=><article key={entry.id}>
        <small>{entry.status==='withdrawn'?'已撤回':entry.scope==='global'?'整个话题':'节点'} · 第 {entry.revision} 版 · {entry.sources.map(s=>s.label).join('、')}</small>
        <p>{entry.value}</p><small>理由 · {entry.reason}</small>
        {entry.status==='active'&&<div className="line">
          <button onClick={()=>{edit(entry);dialog.current.scrollTop=0}}>修订</button>
          <button onClick={()=>retire===entry.id?submit(entry.id):setRetire(entry.id)}>{retire===entry.id?'确认撤回':'撤回'}</button>
          {retire===entry.id&&<button onClick={()=>setRetire('')}>取消</button>}
        </div>}
        {entry.revision>1&&<details><summary>历史版本</summary>{log.filter(old=>old.id===entry.id&&old.revision<entry.revision).map(old=>
          <p key={old.revision}>第 {old.revision} 版 · {old.value}<br/>理由 · {old.reason}</p>)}</details>}
      </article>)}
    </fieldset>
  </dialog>
}
