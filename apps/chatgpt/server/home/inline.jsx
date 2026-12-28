import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {HomeView} from './Home.tsx'
import {HomeHandoff} from './HomeHandoff.tsx'
import './inline.css'
import {UpdateDialog} from './UpdateDialog.jsx'

function LegacyDialog({call,close}){
  const dialog=useRef(null)
  const [items,setItems]=useState([])
  const [busy,setBusy]=useState(true)
  const [message,setMessage]=useState('正在读取…')
  async function run(action,id){
    setBusy(true)
    setMessage(action==='import'?'请在 Windows 窗口选择数据库并确认导入…':'正在读取…')
    try{
      const data=await call(action,id)
      setItems(data.items)
      setMessage(data.cancelled?'已取消，未导入。':action==='import'?
        '已导入 '+data.imported+' 份，跳过 '+data.skipped+' 份。':'已导入 '+data.items.length+' 份文稿')
    }catch(e){setMessage(e.message)}
    finally{setBusy(false)}
  }
  useEffect(()=>{dialog.current.showModal();run('list')},[])
  return <dialog className="gb-legacy" ref={dialog} aria-label="旧版文稿" onCancel={e=>busy?e.preventDefault():close()}>
    <h2>旧版文稿</h2>
    <p>选择 GitBrain-Local 下的 data/codex.sqlite，复制文稿、草稿、历史和附件到本机。已有文稿会跳过，原文件保持不变。</p>
    <div><button disabled={busy} onClick={()=>run('import')}>选择 v23 数据库</button>
      <button disabled={busy} onClick={close}>返回首页</button></div>
    <p role="status">{message}</p>
    <section>{items.map(row=><button disabled={busy} key={row.id} onClick={()=>run('open',row.id)}>{row.title}</button>)}</section>
  </dialog>
}

// Route model replies into this card without putting its read capability in the chat.
export function mountHome({app,token,enter,back,fullscreen}) {
  const host=document.getElementById('home')
  const root=createRoot(host)
  let timer,locked=false,initial='',recent=[],waiting
  async function rpc(action,extra={}) {
    const read=action==='read'
    const result=await app.callServerTool({
      name:read?'get_home':'home_action',arguments:read?{token,...extra}:{token,action,...extra}
    },{timeout:12000})
    if(result.isError || !result._meta?.home)throw Error(result.content?.[0]?.text || '首页连接失败')
    return result._meta.home
  }
  let epoch=0
  function report(rendered,selector) {
    const current=epoch
    let remaining=16
    function check(){
      if(current!==epoch)return
      const visible=el=>el?.getBoundingClientRect().width>0 && el.getBoundingClientRect().height>0
      const ready=rendered!=='workspace' || (
        visible(document.querySelector('#question .tiptap')) &&
        visible(document.querySelector('#answer .tiptap')) &&
        document.querySelector('#lines [data-child] path') &&
        !document.querySelector('.gb-handoff')
      )
      if(ready && visible(document.querySelector(selector))) {
        rpc('read',{rendered}).catch(()=>{})
      }else if(--remaining) setTimeout(check,100)
    }
    setTimeout(check,100)
  }
  const failures={
    timeout:'等待超时，2 分钟内未收到首答。原问题已保留。',
    generation_failed:'Codex 未能生成首答，请重试或修改问题。',
    missing_input:'还需要更多信息，请补充起稿要求。',
    too_long:'首答过长，请缩小范围后重新起稿。'
  }
  function failure(message){
    clearTimeout(timer)
    root.render(<div className="home-error">
      <strong role="alert">{message}</strong>
      {initial && <p>{initial.slice(0,120)}</p>}
      <div>
        {waiting && <button className="primary" onClick={()=>navigate('start',initial)}>重新起稿</button>}
        {waiting && <button onClick={()=>navigate('cancel')}>返回修改</button>}
        <button onClick={()=>navigate('read')}>检查结果</button>
      </div>
    </div>)
  }
  function hold(sending=false,reconnecting=false){
    root.render(<><HomeHandoff title={initial.slice(0,48)} phase="holding"
      expires={sending?undefined:waiting.expires} reconnecting={reconnecting}/>
      {!sending && <div className="gb-cancel">
        <button onClick={()=>navigate('cancel')}>取消起稿</button>
      </div>}</>)
  }
  // Polling must never block cancellation or render a response after another action.
  function poll(reconnecting=false){
    const current=epoch
    const delay=Math.max(100,Math.min(reconnecting?3000:2000,waiting.expires-Date.now()))
    timer=setTimeout(async()=>{
      if(current!==epoch)return
      try{
        const data=await rpc('read')
        if(current===epoch)show(data)
      }catch{
        if(current!==epoch)return
        if(Date.now()>=waiting.expires)return failure('等待超时，暂时无法确认结果。请先检查结果。')
        hold(false,true)
        poll(true)
      }
    },delay)
  }
  function show(data){
    clearTimeout(timer)
    recent=data.recent
    waiting=data.pending
    if(data.board){
      if(host.querySelector('.gb-handoff')){
        root.render(<HomeHandoff title={data.board.title} phase="revealing"/>)
        timer=setTimeout(()=>root.render(null),200)
      }else root.render(null)
      initial=''
      enter(data.board)
      report('workspace','#viewport .paper .tiptap')
    }else if(waiting){
      initial=waiting.prompt
      if(waiting.reason)return failure(failures[waiting.reason] || failures.generation_failed)
      hold()
      poll()
    }else{
      back()
      function render(panel=''){
        root.render(<><HomeView initial={initial} recents={recent} problem="" open={navigate} fullscreen={fullscreen}
          updates={data.pluginVersion?()=>render('update'):undefined}
          library={data.legacy?()=>render('library'):undefined}/>
          {panel==='update'&&<UpdateDialog app={app} token={token} version={data.pluginVersion} close={()=>render()}/>}
          {panel==='library'&&<LegacyDialog close={()=>render()} call={async(action,id)=>{
            const result=await app.callServerTool({name:'legacy_documents',arguments:{token,action,...(id?{id}:{})}},{timeout:105000})
            if(result.isError||!result._meta?.library)throw Error(result.content?.[0]?.text||'连接失败，请重试')
            if(action==='open')await navigate('read')
            return result._meta.library
          }}/>}</>)
      }
      render()
      report('home','#home .wave')
    }
  }
  async function navigate(action,value) {
    if(locked)return
    locked=true
    epoch++
    clearTimeout(timer)
    let stage='读取首页'
    try {
      if(action==='start'){
        initial=value
        stage='创建起稿请求'
        hold(true)
        const state=await rpc('start',{prompt:value,...(waiting?{request:waiting.request}:{})})
        waiting=state.pending
        report('handoff','#home .gb-handoff')
        stage='传递本轮起稿信息'
        const context={request:waiting.request}
        const instruction='这是新的独立起稿请求。仅对本轮 request 调用一次 GitBrain submit_draft，传入 title 和完整 answer。若无法生成，请调用 fail_draft。不要重用上轮请求或另开画布。'
        const ack=await app.updateModelContext({content:[{type:'text',text:instruction+'\n'+JSON.stringify(context)}]},{timeout:8000})
        if(ack?.isError)throw Error('宿主未接收起稿信息')
        stage='发送给 Codex'
        const result=await app.sendMessage({role:'user',content:[{type:'text',text:'请在 GitBrain 中新起一份独立文稿，并将首答回传当前画布：'+value}]},{timeout:15000})
        if(result.isError)throw Error('宿主未接受消息')
        show(state)
      }else{
        const args=action==='resume'?{id:value}:action==='cancel'?{request:waiting.request}:{}
        show(await rpc(action,args))
      }
    }catch(e){
      if(action==='back'){document.getElementById('status').textContent='返回首页失败，请重试。'+e.message;return}
      failure(stage+'失败。'+e.message)
    }finally{locked=false}
  }
  root.render(<div className="home-error" role="status">正在打开 GitBrain…</div>)
  navigate('read')
  return ()=>navigate('back')
}
