// Adapted from member 02's Web HomeView at 5bc7a69. Navigation stays inside this MCP card.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../../../web/src/icons.tsx'
import {Filament, motionPaused, saveMotion} from './Filament.tsx'
import './home.css'

const DEMO_TITLE = 'GitBrain 产品方案'
const EXAMPLE = '求 1 到 40 的整数和'

export function Brand(){
  return <div className="brand"><span><Icon name="branch" size={21} /></span>GitBrain</div>
}

type Topic={id:string,title:string}
export function HomeView({open,recents,initial,problem,fullscreen,library,updates}:{
  updates?:()=>void
  open:(action:'start'|'blank'|'demo'|'resume',value?:string)=>void
  library?:()=>void,recents:Topic[],initial:string,problem:string,fullscreen:()=>void
}){
  const [value,setValue]=useState(initial)
  const [paused,setPaused]=useState(motionPaused)
  const [settings,setSettings]=useState(false)
  const [hint,setHint]=useState('')
  const file=useRef<HTMLInputElement>(null)
  const [show, setShow] = useState(false)
  const [notice, setNotice] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const composing = useRef(false)
  const caret = useRef<number | null>(null)
  const hasInput=!!value.trim()
  const canSubmit=hasInput && value.length<=32000
  const mine = recents.filter(row => row.id !== 'demo')

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setShow(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])

  // The refusal stays until there is something to submit (or the page is left).
  // Adding a space or deleting characters must not silently clear it.
  useEffect(() => { if (canSubmit) setNotice(false) }, [canSubmit])

  useLayoutEffect(() => {
    if (caret.current === null) return
    const position = caret.current
    caret.current = null
    const node = field.current
    if (!node) return
    node.focus({ preventScroll: true })
    node.setSelectionRange(position, position)
  }, [value])

  function submitCurrent() {
    if (composing.current) return
    if (!hasInput) {
      setNotice(true)
      field.current?.focus()
      return
    }
    setNotice(false)
    if(canSubmit) open('start',value.trim())
  }

  function insertNewline() {
    if (composing.current) return
    const node = field.current
    const start = node?.selectionStart ?? value.length
    const end = node?.selectionEnd ?? value.length
    caret.current = start + 1
    setValue(value.slice(0, start) + '\n' + value.slice(end))
  }

  const refuse = notice && !hasInput

  return <div className="home gb-home" onClick={event=>{
    const a=(event.target as HTMLElement).closest('a')
    if(!a)return
    event.preventDefault()
    const id=a.hash.slice(1)
    if(id==='demo')open('demo')
    else open('resume',id)
  }} onKeyDown={event => {
    if(event.key==='Escape')setSettings(false)
    if (event.key !== 'Escape' || !show) return
    const inside = !!menu.current && menu.current.contains(document.activeElement)
    setShow(false)
    if (inside) { event.preventDefault(); trigger.current?.focus() }
  }}>

    <header>
      <Brand/>
      <div className="recent" ref={menu}>
        <button ref={trigger} type="button" aria-expanded={show} aria-controls="gb-recent-panel"
          onClick={() => {setSettings(false);setShow(open => !open)}}>
          <Icon name="history" />最近话题<Icon name="down" size={14} />
        </button>
        {show && <div className="topics gb-topics" id="gb-recent-panel">
          <section aria-labelledby="gb-recent-mine">
            <h3 className="gb-topics-label" id="gb-recent-mine">你的话题</h3>
            {mine.length === 0
              ? <p className="gb-topics-empty">还没有自己的话题。</p>
              : mine.map(row => <a key={row.id} href={'#' + row.id} title={row.title}>
                <Icon name="page" /><span className="gb-topic-title">{row.title}</span>
              </a>)}
          </section>
          <section className="gb-topics-demo" aria-labelledby="gb-recent-demo">
            <h3 className="gb-topics-label" id="gb-recent-demo">示例文稿</h3>
            <a href="#demo" title="示例文稿：GitBrain 产品方案（无需配置模型）"
              aria-label="示例文稿：GitBrain 产品方案（无需配置模型）">
              <Icon name="page" />
              <span className="gb-demo-copy">
                <span className="gb-demo-title">{DEMO_TITLE}</span>
                <span className="gb-demo-sub">无需配置模型</span>
              </span>
            </a>
          </section>
        </div>}
      </div>
      {updates&&<button type="button" className="gb-update-trigger" aria-label="检查更新" title="检查更新"
        onClick={()=>{setSettings(false);setShow(false);updates()}}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 11a8 8 0 0 0-14-4L3 10m0-6v6h6m-5 3a8 8 0 0 0 14 4l3-3m0 6v-6h-6"/>
        </svg><span>检查更新</span>
      </button>}
      <button type="button" className="motion-toggle" title={paused?'播放动效':'暂停动效'} aria-label={paused?'播放动效':'暂停动效'} onClick={()=>{saveMotion(!paused);setPaused(!paused)}}>
        <svg viewBox="0 0 20 20" width="17" height="17" fill="currentColor" aria-hidden="true">
          <path d={paused?'M5 3L17 10L5 17Z':'M5 3h3v14H5zm7 0h3v14h-3z'}/>
        </svg>
      </button>
      <button className="settings-button" aria-label="设置" aria-expanded={settings} onClick={()=>setSettings(!settings)}><Icon name="settings"/></button>
      {settings && <div className="topics gb-topics options">
        <button onClick={()=>{fullscreen();setSettings(false)}}>切换全屏</button>
        {['跟随系统','浅色','深色'].map((label,i)=><button key={label} onClick={()=>{
          if(!i) delete document.documentElement.dataset.mode
          else document.documentElement.dataset.mode=i===1?'light':'dark'
          setSettings(false)
        }}>{label}</button>)}
      </div>}
    </header>
    <main>
      <Filament quiet={hasInput} paused={paused}/>
      <h1>从一句话，展开思路</h1>
      <p className="gb-promise" id="gb-promise" data-writing={hasInput}>先写初稿，再划选原句追问，把不同分支合进一份文稿。</p>
      <div className="gb-composer">
        <div className="prompt-entry">
          <textarea ref={field} autoFocus rows={1} aria-label="开启话题" aria-describedby={refuse?'gb-empty':'gb-promise'} aria-invalid={refuse}
            maxLength={32000} enterKeyHint="send" value={value} onChange={event=>{setValue(event.target.value);setHint('')}}
            onCompositionStart={() => { composing.current = true }}
            onCompositionEnd={() => { composing.current = false }}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.repeat && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                event.preventDefault()
                submitCurrent()
              }
            }} />
          {!value && <span className="prompt-hint" aria-hidden="true">
            点击这里，输入问题或写作要求…
          </span>}
        </div>
        {refuse && <div id="gb-empty" role="status">
          请在上方输入问题，再点「开始起稿」。
          <button type="button" onClick={()=>{
            setValue(EXAMPLE)
            setHint('')
            caret.current=EXAMPLE.length
          }}>填入示例题</button>
        </div>}
        {(problem || hint || value.length>32000) && <p className="message" role="alert">{hint || problem || '请将内容控制在 32000 字以内'}</p>}
        <div className="gb-controls">
          <div className="media-buttons">
            <input hidden ref={file} type="file" accept=".md,.txt" onChange={async e=>{
              const f=e.target.files?.[0];e.target.value=''
              if(!f)return
              if(f.size>128000 || !/\.(txt|md)$/i.test(f.name))return setHint('请选择不超过 128 KB 的 TXT 或 Markdown 文件')
              try{
                const text=(await f.text()).replace(/\r\n?/g,'\n')
                setValue(v=>v?v+'\n'+text:text)
                setHint('文本已加入输入框，确认后再发送给 Codex。')
              }catch{setHint('无法读取文件，请直接粘贴文本。')}
            }}/>
            <button title="插入本地文本" aria-label="插入本地文本" onClick={()=>file.current?.click()}><Icon name="plus" size={21}/></button>
            <button title="语音输入说明" aria-label="语音输入说明" onClick={()=>{field.current?.focus();setHint('可使用系统听写输入，Windows 请按 Win + H。')}}><Icon name="mic" size={18}/></button>
          </div>
          <span className="gb-model" title="由当前 Codex 对话生成"><i/>模型起稿</span>
          <button type="button" className="gb-button gb-button-secondary" onPointerDown={event=>event.preventDefault()} onClick={insertNewline}>
            换行<kbd aria-hidden="true">Shift + Enter</kbd>
          </button>
          <button type="button" className="gb-button gb-button-primary" aria-label="开始起稿，发送话题" aria-disabled={value.length>32000} data-empty={!hasInput}
            onPointerDown={event=>event.preventDefault()} onClick={submitCurrent}>
            开始起稿<kbd aria-hidden="true">↵</kbd>
          </button>
        </div>
      </div>
      <footer className="gb-footer">
        <button type="button" onClick={()=>open('blank')} title="从空白文稿开始，不调用模型"><Icon name="pen" size={17}/>空白写作</button>
        <a className="gb-example-link" href="#demo" aria-label="不知道怎么开始？先看示例文稿"><Icon name="board" size={17}/>看示例画布</a>
        {library && <button type="button" onClick={library}><Icon name="history" size={17}/>旧版文稿</button>}
      </footer>
      {mine[0] && <a className="gb-continue" href={'#'+mine[0].id} title={mine[0].title}><Icon name="history" size={16}/>接着写<span>{mine[0].title}</span>→</a>}
    </main>
  </div>
}
