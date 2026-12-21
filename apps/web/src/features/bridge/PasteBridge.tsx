import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {prefix, transfer, unpack} from '@gitbrain/bridge'
import type {Capture,WorkspaceBridge} from '@gitbrain/core/v1'
import {localDocument,type Manuscript,type Evidence} from '../../store.ts'
import {Overlay} from '../document/Panels.tsx'
import {connectPanel,inDsh} from '../../adapters/dsh.ts'
import {answerBody,answerMarkdown} from '../../adapters/answer.ts'
import {recent} from '../home/recent.ts'
import {excerptTitle} from '../document/markdown.ts'
import {unsaved} from '../document/workspace.ts'

// Only the explicit confirmation follows the one in-panel navigation.
let confirmed:{id:string;value:Capture;item:Imported;answer:boolean;format:boolean}|undefined
if(inDsh) window.addEventListener('hashchange',()=>{
  if (confirmed && location.hash.slice(1)!==confirmed.id) confirmed=undefined
})

type Imported={content:Manuscript;markdown:string;evidence:Evidence[]}
// Scoped to our own preview dialog: the shared Overlay, its other callers and
// the canvas keep their existing appearance and behaviour.
const reviewStyle=`
dialog[aria-label="核对摘录"] {
  width:min(600px,calc(100vw - 28px)); max-height:88dvh; padding:0; overflow:hidden;
  border:1px solid light-dark(#ddd,#505050); border-radius:20px; background:light-dark(#fafafa,#252525); color:light-dark(#202020,#eee);
  box-shadow:0 28px 80px #11111133,0 2px 10px #11111114;
  animation:gb-review-in .16s cubic-bezier(.2,.7,.2,1);
}
dialog[aria-label="核对摘录"]::backdrop { background:#11111152; backdrop-filter:blur(2px); animation:gb-review-backdrop .16s ease-out; }
dialog[aria-label="核对摘录"] .window { padding:22px 24px 20px; max-height:88dvh; overflow-y:auto; }
dialog[aria-label="核对摘录"] .window>.line:first-child { align-items:flex-start; gap:12px; }
dialog[aria-label="核对摘录"] .window>.line:first-child h2 { margin:2px 0 0; color:light-dark(#202020,#eee); font-size:22px; font-weight:600; line-height:1.4; letter-spacing:.01em; }
dialog[aria-label="核对摘录"] .window>.line:first-child button[aria-label="关闭"] { flex:none; display:grid; place-items:center; width:44px; height:44px; padding:0; margin:-8px -8px 0 0; border:0; border-radius:12px; color:light-dark(#575757,#bbb); }
dialog[aria-label="核对摘录"] .window>.line:first-child button[aria-label="关闭"]:hover { background:light-dark(#fafafa,#252525); color:light-dark(#202020,#eee); }
dialog[aria-label="核对摘录"] button:focus-visible { outline:2px solid light-dark(#202020,#eee); outline-offset:2px; }
.gb-review-body { margin-top:14px; }
.gb-review-label { margin:0 0 5px; color:light-dark(#575757,#bbb); font-size:12.5px; font-weight:600; line-height:1.4; letter-spacing:.08em; }
.gb-review-title { margin:0; color:light-dark(#202020,#eee); font-size:21px; font-weight:600; line-height:1.5; overflow-wrap:anywhere; }
.gb-review-url { margin:5px 0 0; color:light-dark(#575757,#bbb); font-size:12.5px; line-height:1.55; overflow-wrap:anywhere; }
.gb-review-excerpt-label { margin-top:18px; }
dialog[aria-label="核对摘录"] .gb-review-excerpt { display:block; box-sizing:border-box; margin:0; padding:14px 16px; max-height:36dvh; overflow-y:auto; overscroll-behavior:contain; border:1px solid light-dark(#ddd,#505050); border-left:3px solid light-dark(#575757,#bbb); border-radius:10px; background:light-dark(#eee,#333); color:light-dark(#202020,#eee); font:400 17px/1.75 var(--sans); letter-spacing:.005em; white-space:pre-wrap; overflow-wrap:anywhere; user-select:text; }
.gb-review-note { margin:16px 0 0; color:light-dark(#575757,#bbb); font-size:14px; line-height:1.72; }
.gb-review-alert { margin:14px 0 0; padding:11px 13px; border:1px solid light-dark(#ddd,#505050); border-left:3px solid light-dark(#575757,#bbb); border-radius:9px; background:light-dark(#fafafa,#252525); color:light-dark(#575757,#bbb); font-size:14px; line-height:1.6; }
.gb-review-actions { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:10px; margin-top:18px; padding-top:16px; border-top:1px solid light-dark(#ddd,#505050); }
.gb-review-actions button { min-height:44px; padding:0 18px; border-radius:10px; font-size:14.5px; font-weight:600; line-height:1.3; }
.gb-review-cancel { border:1px solid light-dark(#575757,#bbb); background:transparent; color:light-dark(#202020,#eee); }
.gb-review-cancel:hover:not(:disabled) { background:light-dark(#fafafa,#252525); color:light-dark(#202020,#eee); }
.gb-review-confirm { min-width:128px; border:1px solid light-dark(#202020,#eee); background:light-dark(#202020,#eee); color:light-dark(#fafafa,#252525); }
.gb-review-confirm:hover:not(:disabled) { background:light-dark(#202020,#eee); color:light-dark(#fafafa,#252525); }
.gb-review-actions button:disabled { opacity:.58; cursor:default; }
@keyframes gb-review-in { from { opacity:0; transform:translateY(6px) } to { opacity:1; transform:none } }
@keyframes gb-review-backdrop { from { opacity:0 } to { opacity:1 } }
@media(max-width:520px) {
  dialog[aria-label="核对摘录"] { width:calc(100vw - 24px); max-height:90dvh; }
  dialog[aria-label="核对摘录"] .window { padding:18px; }
  .gb-review-title { font-size:20px; }
  dialog[aria-label="核对摘录"] .gb-review-excerpt { max-height:32dvh; font-size:16px; }
  .gb-review-actions { display:grid; grid-template-columns:1fr 1fr; }
  .gb-review-actions button { width:100%; min-width:0; }
}
@media(prefers-reduced-motion:reduce) {
  dialog[aria-label="核对摘录"],dialog[aria-label="核对摘录"]::backdrop { animation:none; }
}
`
function material(value:Capture,asChatNode=false,format=false):Imported {
  const title=value.title || '外部摘录'
  const body:Manuscript['body']={type:'doc',content:value.text.split(/\r?\n/).map(text=>({
    type:'paragraph',content:text?[{type:'text',text}]:[]
  }))}
  const url=value.url
  if(url) body.content!.push({type:'paragraph',content:[{
    type:'text',text:'来源 · '+new URL(url).hostname,marks:[{type:'link',attrs:{href:url}}]
  }]})
  // Initial version is literal text, even when the web page supplied Markdown.
  const markdown=value.text.replace(/([\\\x60*_{}\[\]()#+.!|<>~-])/g,'\\$1')+
    (url?'\n\n[来源]('+url.replaceAll('(','%28').replaceAll(')','%29')+')':'')
  const heading=asChatNode?'dsh · '+excerptTitle(value.text.trim().replace(/^#+\s*|\*\*/g,''),28):title
  const evidence=[{label:title,text:url||title,inserted:value.text}]
  if(format) {
    const markdown=asChatNode?value.text:answerMarkdown(value.text,heading)
    return {content:{title:heading,body:answerBody(markdown)},markdown,evidence}
  }
  return {content:{title:heading,body},markdown,evidence}
}

export function PasteBridge({topic='',snapshot=()=>[],create}:{
  topic?:string;snapshot?:WorkspaceBridge['snapshot'];create?:(item:Imported)=>void
}) {
  const [value,setValue]=useState<Capture>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [target,setTarget]=useState(create?topic:'')
  const [fromChat,setFromChat]=useState(false)
  const [answer,setAnswer]=useState(false)
  const [format,setFormat]=useState(false)
  useEffect(()=>{
    if(!inDsh)return
    const opening=confirmed
    confirmed=undefined
    if(opening?.id===topic){
      setValue(opening.value)
      setFromChat(true)
      setAnswer(opening.answer);setFormat(opening.format)
      if(create){
        try{create(opening.item);close(false)}
        catch{setError('未能导入，请检查本地存储后重试。')}
      }else setError('这个画布已清空，请恢复节点或新建话题。')
    }
    return connectPanel(topic,(capture,whole)=>{
      setAnswer(whole);setFormat(whole)
      setValue(capture);setFromChat(true);setTarget(create?topic:'')
    })
  },[topic])
  const returnFocus=useRef<HTMLElement|null>(null)
  const restoreFrame=useRef<number|undefined>(undefined)
  useEffect(()=>()=>{if(restoreFrame.current!==undefined)cancelAnimationFrame(restoreFrame.current)},[])
  useEffect(()=>{
    function paste(event:ClipboardEvent) {
      if (document.querySelector('dialog[open]')) return
      const raw=event.clipboardData?.getData('text/plain')
      if (!raw) return
      // Windows exposes clipboard line breaks as CRLF. Normalize the incoming
      // text only; pack() and the shared bridge protocol remain LF-delimited.
      const normalized=raw.replace(/\r\n?/g,'\n')
      if (!normalized.startsWith(prefix)) return
      event.preventDefault()
      event.stopPropagation()
      if(restoreFrame.current!==undefined){cancelAnimationFrame(restoreFrame.current);restoreFrame.current=undefined}
      const previous=document.activeElement
      returnFocus.current=previous instanceof HTMLElement&&previous!==document.body?previous:null
      try { setValue(unpack(normalized));setError('') }
      catch {setError('摘录格式或来源无效，请重新复制。')}
    }
    window.addEventListener('paste',paste,true)
    return ()=>window.removeEventListener('paste',paste,true)
  },[])
  function close(restore=true){
    if(restoreFrame.current!==undefined){cancelAnimationFrame(restoreFrame.current);restoreFrame.current=undefined}
    const target=restore?returnFocus.current:null
    returnFocus.current=null
    setValue(undefined);setError('');setFromChat(false);setTarget(create?topic:'')
    setAnswer(false);setFormat(false)
    if(!target?.isConnected)return
    restoreFrame.current=requestAnimationFrame(()=>{
      restoreFrame.current=undefined
      if(target.isConnected){try{target.focus({preventScroll:true})}catch{/* The input may have been removed by navigation. */}}
    })
  }
  const bridge:WorkspaceBridge={workspaceId:topic,snapshot,async importSelection(input){
    const destination=fromChat?target:topic
    let item:Imported
    try {item=material(input,fromChat && !!destination,fromChat && answer && format)}
    catch {
      setError('这条回答有无法安全排版的内容。请取消勾选 Markdown，按原文导入。')
      return 'cancelled'
    }
    if(fromChat && destination!==topic && unsaved.size)
      throw Error('请先保存文稿或选择当前画布。')
    if (fromChat && destination && destination!==topic) {
      confirmed={id:destination,value:input,item,answer,format}
      location.hash=destination
    }
    else if (create && destination) create(item)
    else {
      const id=crypto.randomUUID()
      const doc=localDocument(item.markdown,'gitbrain-topic-'+id,item.content,item.evidence)
      try {await doc.history()} finally {await doc.close()}
      location.hash=id
    }
    return 'imported'
  }}
  async function accept(){
    if (!value || busy) return
    setBusy(true)
    setError('')
    try { if(await transfer({capture:async()=>value},bridge)==='imported')close(false) }
    catch {setError(fromChat && unsaved.size && topic!==target?'有未保存编辑，请先保存或选择当前画布。':'未能导入，请检查本地存储后重试。')}
    finally {setBusy(false)}
  }
  return value||error ? createPortal(<>
    <style>{reviewStyle}</style>
    <Overlay name="核对摘录" close={()=>{if(!busy)close()}}>
      <div className="gb-review-body">
        {value && <>
          <p className="gb-review-label">{fromChat?'会话标题':'来源标题'}</p>
          <h3 className="gb-review-title">{value.title||'外部摘录'}</h3>
          {value.url && <p className="gb-review-url">{value.url}</p>}
          <p className="gb-review-label gb-review-excerpt-label">摘录原文</p>
          <blockquote className="gb-review-excerpt">{value.text}</blockquote>
          {fromChat && answer && <label className="gb-format">
            <input type="checkbox" checked={format} disabled={busy}
              onChange={e=>{setFormat(e.target.checked);setError('')}}/>按 Markdown 排版这条回答
          </label>}
          {fromChat && <label className="gb-target">放到哪里
            <select value={target} onChange={e=>setTarget(e.target.value)} disabled={busy}>
              <option value="">新话题</option>
              {create && <option value={topic}>当前画布 · {recent().find(row=>row.id===topic)?.title || '未命名文稿'}</option>}
              {recent().filter(row=>row.time && row.id!==topic)
                .map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
            </select>
          </label>}
          <p className="gb-review-note">{fromChat?'只导入原文和会话标题，不调用模型。'+(target?'摘录会放在上次编辑的节点旁。':''):'导入只写入当前浏览器的本地存储，不会自动调用模型。以后你主动续写时，相关段落会交给已配置的模型。'}</p>
        </>}
        {error && <p role="alert" className="gb-review-alert">{error}</p>}
        {value && <div className="gb-review-actions">
          <button className="gb-review-cancel" disabled={busy} onClick={()=>close()}>取消</button>
          <button className="gb-review-confirm" disabled={busy} aria-busy={busy} onClick={accept}>
            {busy?'正在导入…':(fromChat?target:create)?'导入为节点':'导入为新话题'}</button>
        </div>}
      </div>
    </Overlay>
  </>,document.body):null
}
