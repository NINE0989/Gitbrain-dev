import {useEffect,useLayoutEffect,useRef,useState,type ClipboardEvent,type Dispatch,type RefObject,type SetStateAction} from 'react'
import type {Attachment} from '@gitbrain/runtime'
import {Icon} from '../../icons.tsx'
import {accept,attach} from './attachments.ts'
import {recognize,record} from './audio.ts'

type Phase='idle'|'reading'|'permission'|'recording'|'recognizing'
export const defaultInstruction='请分析所附材料，整理其中的要点。'

export function useMedia(field:RefObject<HTMLTextAreaElement|null>,write:Dispatch<SetStateAction<string>>,disabled=false,scope?:object,onEdit?:()=>void) {
  const [files,setFiles]=useState<Attachment[]>([])
  const [phase,setPhase]=useState<Phase>('idle')
  const [seconds,setSeconds]=useState(0)
  const [error,setError]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const current=useRef<AbortController|null>(null)
  const finish=useRef<()=>void>(undefined)
  function cancel() {
    current.current?.abort()
    current.current=null
    setPhase('idle')
  }
  useLayoutEffect(()=>{
    cancel()
    setFiles(old=>old.length?[]:old)
    setError('')
    return ()=>current.current?.abort()
  },[scope])
  useLayoutEffect(()=>{if(disabled) cancel()},[disabled])
  useEffect(()=>{
    if (phase!=='recording') return
    const start=Date.now()
    setSeconds(0)
    const id=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),500)
    return ()=>clearInterval(id)
  },[phase])

  async function process(added?:File[]) {
    if (disabled || current.current) return
    const task=current.current=new AbortController()
    const {signal}=task
    setError('')
    try {
      if (added) {
        setPhase('reading')
        const result=await attach(files,added)
        if (!signal.aborted) {
          onEdit?.()
          setFiles(result)
        }
      } else {
        setPhase('permission')
        const audio=await record(signal,stop=>{
          finish.current=stop
          setPhase('recording')
        })
        signal.throwIfAborted()
        setPhase('recognizing')
        const text=await recognize(audio,signal)
        if (!signal.aborted) {
          onEdit?.()
          write(previous=>previous+(previous && !/\s$/.test(previous)?' ':'')+text)
        }
      }
      if (!signal.aborted && (document.activeElement===document.body ||
          input.current?.parentElement?.contains(document.activeElement))) {
        field.current?.focus({preventScroll:true})
      }
    } catch(error) {
      if (signal.aborted) return
      setError(error instanceof DOMException ? (error.name==='NotAllowedError'?'请允许浏览器访问麦克风。':'无法录音，请检查麦克风或重试。')
        :error instanceof Error && !(error instanceof TypeError)?error.message:'读取失败，请检查网络和本机配置。')
    } finally {
      if (current.current===task) {
        current.current=null
        setPhase('idle')
      }
    }
  }
  const busy=phase!=='idle'
  const recording=phase==='recording'
  const voiceTitle=recording?'结束录音并转写':'语音输入'
  const buttons=<div className="media-buttons">
    <input ref={input} type="file" hidden multiple accept={accept} aria-label="选择附件" onChange={e=>{
      if(e.target.files?.length) void process(Array.from(e.target.files))
      e.target.value=''
    }}/>
    <button type="button" aria-label="添加附件" title="添加图片、PDF 或文字附件" disabled={disabled || busy}
      onClick={()=>input.current?.click()}><Icon name="plus" size={21}/></button>
    <button type="button" aria-label={voiceTitle} aria-pressed={recording}
      title={recording?voiceTitle:'语音输入 · 结束后发送至当前服务转写，文字可修改'}
      disabled={disabled || busy && !recording} onClick={()=>recording?finish.current?.():void process()}>
      <Icon name={recording?'square':'mic'} size={18}/>
    </button>
  </div>
  const shelf=(!!files.length || busy || error) && <div className="media-shelf">
    {files.map((file,i)=><div key={i} className="attachment" title={file.name}>
      {file.kind==='image'?<img alt="" src={file.data}/>:<Icon name="page" size={16}/>}
      <span>{file.name}</span>
      <button disabled={busy || disabled} aria-label={'移除 '+file.name} onClick={()=>{
        onEdit?.()
        setFiles(files.filter((_,index)=>index!==i))
        setError('')
      }}><Icon name="close" size={14}/></button>
    </div>)}
    {busy && <div className="media-status" role="status">
      {recording?<><i/>{seconds} 秒 · 停止后转写</>:phase==='reading'?'正在读取附件…':phase==='permission'?'正在打开麦克风…':'正在转写…'}
      <button onClick={cancel}>取消</button></div>}
    {error && <div className="media-error" role="alert">{error}<button aria-label="关闭提示" onClick={()=>setError('')}><Icon name="close" size={14}/></button></div>}
  </div>
  function paste(e:ClipboardEvent) {
    if (!e.clipboardData.files.length) return
    e.preventDefault()
    void process(Array.from(e.clipboardData.files))
  }
  return {files,setFiles,buttons,shelf,paste,busy,cancel}
}
