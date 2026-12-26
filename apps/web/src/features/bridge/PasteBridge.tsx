import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {prefix, transfer, unpack} from '@gitbrain/bridge'
import type {Capture,WorkspaceBridge} from '@gitbrain/core/v1'
import {localDocument,type Manuscript,type Evidence} from '../../store.ts'
import {Overlay} from '../document/Panels.tsx'

// Windows clipboard events can turn the protocol header's LF into CRLF.
const windowsPrefix=prefix.replace('\n','\r\n')

type Imported={content:Manuscript;markdown:string;evidence:Evidence[]}
function material(value:Capture):Imported {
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
  return {content:{title,body},markdown,evidence:[{label:title,text:url||title,inserted:value.text}]}
}

export function PasteBridge({topic='',snapshot=()=>[],create}:{
  topic?:string;snapshot?:WorkspaceBridge['snapshot'];create?:(item:Imported)=>void
}) {
  const [value,setValue]=useState<Capture>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    function paste(event:ClipboardEvent) {
      if (document.querySelector('dialog[open]')) return
      const raw=event.clipboardData?.getData('text/plain')
      const text=raw?.startsWith(windowsPrefix) ? prefix+raw.slice(windowsPrefix.length) : raw
      if (!text?.startsWith(prefix)) return
      event.preventDefault()
      event.stopPropagation()
      try { setValue(unpack(text));setError('') }
      catch {setError('摘录格式或来源无效，请重新复制。')}
    }
    window.addEventListener('paste',paste,true)
    return ()=>window.removeEventListener('paste',paste,true)
  },[])
  function close(){setValue(undefined);setError('')}
  const bridge:WorkspaceBridge={workspaceId:topic,snapshot,async importSelection(input){
    const item=material(input)
    if (create) create(item)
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
    try { await transfer({capture:async()=>value},bridge);close() }
    catch {setError('未能导入，请检查本地存储。')}
    finally {setBusy(false)}
  }
  return value||error ? createPortal(<Overlay name="导入摘录" close={()=>{if(!busy)close()}}>
    {value && <>
      <h3>{value.title||'外部摘录'}</h3>
      {value.url && <small>{value.url}</small>}
      <blockquote style={{whiteSpace:'pre-wrap'}}>{value.text}</blockquote>
      <p>仅保存在本机，导入时不会调用模型。</p>
      <div className="line bottom"><button disabled={busy} onClick={close}>取消</button>
        <button disabled={busy} className="primary" onClick={accept}>{create?'导入为节点':'导入为新话题'}</button></div>
    </>}
    {error && <p role="alert">{error}</p>}
  </Overlay>,document.body):null
}
