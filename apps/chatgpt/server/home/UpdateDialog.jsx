import {useState,useEffect,useRef} from 'react'

export function UpdateDialog({app,token,version,close}){
  const dialog=useRef(null)
  const lock=useRef(false)
  const [info,setInfo]=useState({})
  const [phase,setPhase]=useState('check')
  const [error,setError]=useState('')
  const busy=phase==='check'||phase==='install'
  const stale=info.current&&version!==info.current
  const offer=!!info.ticket&&!error
  async function run(action){
    if(lock.current)return
    lock.current=true
    setPhase(action)
    setError('')
    try{
      const args=action==='check'?{token,action}:{token,action,ticket:info.ticket}
      const result=await app.callServerTool({name:'plugin_update',arguments:args},{timeout:action==='check'?110000:160000})
      if(result.isError||!result._meta?.update){
        setError(result.content?.[0]?.text||'没有收到版本信息，请重试。')
        setPhase('failed')
        return
      }
      setInfo(result._meta.update)
      setPhase('done')
    }catch{
      setError(action==='install'?'更新连接中断。请重新检查版本，若无法连接，请在新对话中打开 GitBrain。':'检查超时或连接中断，请重试。')
      setPhase('failed')
    }finally{lock.current=false}
  }
  useEffect(()=>{dialog.current.showModal();run('check')},[])
  const title=error?'暂时无法确认版本':phase==='check'?'正在检查更新…':phase==='install'?'正在安装更新…':
    info.updated?'更新已安装':offer?'发现新版本':info.current===info.latest?'已是最新版本':'暂无可安装的更新'
  return <dialog ref={dialog} className="gb-updates" aria-labelledby="gb-update-title"
    onCancel={e=>phase==='install'?e.preventDefault():close()}>
    <small>GitBrain Team</small>
    <h2 id="gb-update-title" role="status">{title}</h2>
    <dl>
      <div><dt>当前版本</dt><dd>{info.current||version}</dd></div>
      <div><dt>最新版本</dt><dd>{info.latest||'—'}</dd></div>
    </dl>
    {error?<p role="alert">{error}</p>:info.notes&&<>
      <h3>更新说明</h3>
      <ul>{info.notes.map((note,i)=><li key={i}>{note}</li>)}</ul>
    </>}
    {phase==='check'&&<p>正在读取团队市场的发布信息，不会上传文稿。</p>}
    {phase==='install'&&<p>正在更新本机插件，请保持 Codex 开启。</p>}
    {!busy&&!error&&offer&&<p>请先保存其他画布的修改。确认后将从 GitBrain Team 安装新版，保留本机文稿。</p>}
    {!busy&&stale&&<p>此画布仍为 {version}。请在新对话中重新打开 GitBrain 使用已安装版本。</p>}
    <div className="gb-update-actions">
      <button disabled={phase==='install'} onClick={close}>{offer||phase==='check'?'取消':'关闭'}</button>
      {!busy&&<button className="gb-update-primary" onClick={()=>run(offer?'install':'check')}>
        {offer?'确认更新':'重新检查'}</button>}
    </div>
  </dialog>
}
