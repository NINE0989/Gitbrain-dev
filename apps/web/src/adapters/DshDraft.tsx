import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Overlay} from '../features/document/Panels.tsx'
import {Icon} from '../icons.tsx'

export function DshDraft({text,answer}:{text:string;answer:string}){
  const [visible,setVisible]=useState(false)
  const [destination,setDestination]=useState<string>()
  const [content,setContent]=useState(text)
  const once=useRef(false)
  useEffect(()=>{
    if(!visible)return
    function receive(e:MessageEvent){
      if(e.origin!==location.origin || e.source!==window.parent || e.data?.type!=='gitbrain:destination')return
      setDestination(e.data.title||'')
    }
    window.addEventListener('message',receive)
    window.parent.postMessage({type:'gitbrain:check'},location.origin)
    const timer=setTimeout(()=>setDestination(d=>d??''),3500)
    return ()=>{clearTimeout(timer);window.removeEventListener('message',receive)}
  },[visible])
  const close=()=>setVisible(false)
  return <>
    <button type="button" aria-label="带回 dsh 草稿" title="带回 dsh 草稿" onClick={()=>{
      once.current=false
      setContent(text);setDestination(undefined);setVisible(true)
    }}><Icon name="chat" size={16}/>带回聊天</button>
    {visible && createPortal(<Overlay name="带回聊天草稿" close={close}>
      <p role="status">{destination===undefined?'正在确认会话…':destination?
        '追加到「'+destination+'」的输入框，保留原草稿，不会发送。':'会话已变化或不可编辑。请返回 dsh 选择会话后重试。'}</p>
      {answer && <div className="line">
        <button onClick={()=>setContent(text)}>使用选文</button>
        <button onClick={()=>setContent(answer)}>使用这轮回答</button>
      </div>}
      <textarea rows={6} aria-label="要带回的内容" value={content} onChange={e=>setContent(e.target.value)}/>
      {content.length>32000 && <p role="alert">请缩短到 32000 个字符以内。</p>}
      <div className="line bottom"><button onClick={close}>取消</button>
        <button className="primary" disabled={!destination||!content.trim()||content.length>32000} onClick={()=>{
          if(once.current)return
          once.current=true
          window.parent.postMessage({type:'gitbrain:append',text:content},location.origin)
        }}>追加到草稿</button>
      </div>
    </Overlay>,document.body)}
  </>
}
