import { useEffect, useRef, useState } from 'react'

type Status={
  providers:{id:string;name:string;base:string;example:string}[]
  provider:string; model:string; host:string; ready:boolean; expired:boolean
}

export function ModelSettings() {
  const [status,setStatus]=useState<Status>()
  const [provider,setProvider]=useState('')
  const [model,setModel]=useState('')
  const secret=useRef<HTMLInputElement>(null)
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const request=useRef<AbortController|null>(null)
  async function update(action:'load'|'apply'|'reset') {
    if (request.current) return
    const controller=new AbortController()
    request.current=controller
    setPending(true)
    setError('')
    setNotice('')
    try {
      const response=await fetch('/api/model',{
        signal:controller.signal,cache:'no-store',redirect:'error',
        ...(action==='load' ? {} : {
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(action==='reset' ? {action} :
            {action,provider,model:model.trim(),key:secret.current?.value.trim() || ''})
        })
      })
      const next=await response.json()
      if (controller.signal.aborted) return
      if (!response.ok || !Array.isArray(next.providers)) {
        setError(next.error || '配置失败，未更改当前模型。')
        return
      }
      setStatus(next)
      setProvider(next.provider || next.providers[0].id)
      setModel(next.provider ? next.model : next.providers[0].example)
      if (action!=='load') setNotice(action==='reset'?'已清除临时配置。':'测试通过，后续请求将使用新模型。')
    } catch {
      if (!controller.signal.aborted) setError('无法访问本机模型服务，请确认已启动最新版 GitBrain。')
    } finally {
      if (request.current===controller) {
        if (secret.current) secret.current.value=''
        request.current=null
        setPending(false)
      }
    }
  }
  useEffect(()=>{
    void update('load')
    return ()=>{request.current?.abort();request.current=null}
  },[])
  const selected=status?.providers.find(p=>p.id===provider)
  return <div className="model-settings">
    {status && <div className="model-status">
      <strong>{status.expired?'临时配置已失效':status.provider?'当前会话':'本机默认'}</strong>
      <span>{status.ready ? status.model+' · '+status.host : '请配置模型服务'}</span>
    </div>}
    {status && <fieldset disabled={pending}>
      <label>模型服务<select value={provider} onChange={e=>{
        const id=e.target.value
        setProvider(id)
        setModel(id===status.provider ? status.model : status.providers.find(p=>p.id===id)!.example)
        if (secret.current) secret.current.value=''
        setNotice('')
        setError('')
      }}>{status.providers.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>模型 ID<input value={model} maxLength={128} spellCheck={false} autoComplete="off"
        onChange={e=>{setModel(e.target.value);setNotice('')}}/></label>
      <label>API 密钥<input type="password" ref={secret} autoComplete="off" spellCheck={false} maxLength={4096}
        placeholder={status.provider===provider?'留空沿用当前会话密钥':'请输入所选服务的密钥'}/></label>
      <p>测试会向 {selected && new URL(selected.base).host} 发送一条短消息，可能计费，不含文稿。密钥只存于本机服务内存，最长 12 小时，重启服务后失效。</p>
    </fieldset>}
    {error && <p role="alert">{error}</p>}
    {pending && <p role="status">{status?'正在验证配置…':'正在读取配置…'}</p>}
    {notice && <p role="status">{notice}</p>}
    {status ? <div className="line settings-end">
      <button disabled={pending || (!status.provider && !status.expired)} onClick={()=>void update('reset')}>恢复本机默认</button>
      <button className="primary" disabled={pending || !model.trim()} onClick={()=>void update('apply')}>测试并应用</button>
    </div> : !pending && <button onClick={()=>void update('load')}>重新加载</button>}
  </div>
}
