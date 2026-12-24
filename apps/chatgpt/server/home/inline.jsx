import {createRoot} from 'react-dom/client'
import {HomeView} from './Home.tsx'
import {HomeHandoff} from './HomeHandoff.tsx'
import './inline.css'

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
  function report(rendered,selector) {
    let remaining=16
    function check(){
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
      hold()
      timer=setTimeout(()=>navigate('read'),2200)
    }else{
      back()
      const problem=initial?'起稿未完成，已保留输入，请检查后再试。':''
      root.render(<HomeView initial={initial} recents={recent} problem={problem} open={navigate} fullscreen={fullscreen}/>)
      report('home','#home .wave')
    }
  }
  function hold(){
    root.render(<><HomeHandoff title={initial.slice(0,48)} phase="holding"/>
      <div className="gb-cancel"><button onClick={()=>navigate('cancel')}>取消起稿</button></div></>)
  }
  async function navigate(action,value) {
    if(locked)return
    locked=true
    clearTimeout(timer)
    try {
      if(action==='start'){
        initial=value
        const state=await rpc('start',{prompt:value})
        waiting=state.pending
        hold()
        report('handoff','#home .gb-handoff')
        const context={request:waiting.request}
        await app.updateModelContext({content:[{type:'text',text:'请按用户要求起稿，调用一次 GitBrain submit_draft，照抄 request 并提供 title 和完整 answer，无需另开画布。\n'+JSON.stringify(context)}]},{timeout:8000})
        const result=await app.sendMessage({role:'user',content:[{type:'text',text:'请在 GitBrain 中起稿：'+value}]},{timeout:15000})
        if(result.isError)throw Error('宿主未接受消息')
        // A slow host can accept the message before the first refresh succeeds.
        show(state)
      }else{
        const args=action==='resume'?{id:value}:action==='cancel'?{request:waiting.request}:{}
        show(await rpc(action,args))
      }
    }catch(e){
      if(action==='read' && waiting && Date.now()<waiting.expires){
        timer=setTimeout(()=>navigate('read'),3000)
        return
      }
      root.render(<div className="home-error" role="alert">{e.message}
        <button onClick={()=>navigate('read')}>重新读取</button>
        {waiting && <button onClick={()=>navigate('cancel')}>取消起稿并返回</button>}
      </div>)
    }finally{locked=false}
  }
  root.render(<div className="home-error" role="status">正在打开 GitBrain…</div>)
  navigate('read')
  return ()=>navigate('back')
}
