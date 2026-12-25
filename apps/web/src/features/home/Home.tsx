import type { Attachment } from '@gitbrain/runtime'
import { defaultInstruction, useMedia } from '../media/useMedia.tsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DisplaySettings } from '../../DisplaySettings.tsx'
import { Icon } from '../../icons.tsx'
import { PasteBridge } from '../bridge/PasteBridge.tsx'
import { QuotePreview } from '../document/QuotePreview.tsx'
import {Filament, motionPaused, saveMotion} from './Filament.tsx'
import type { RecentTopic } from './recent.ts'
import {TopicIndex} from '../intelligence/TopicIndex.tsx'
import './home.css'

// Only the embedded build advertises a local model endpoint and parent panel.
const inDsh = document.documentElement.dataset.dsh === 'true'
function backToChat() {
  if (inDsh) window.parent.postMessage('gitbrain:back', location.origin)
}

const DEMO_TITLE = 'GitBrain 产品方案'
const PROMPT_HINT = '从一句话，展开思路'
const EMPTY_NOTICE = '先写下一句，再开始起稿。'

export function Brand(){
  return <div className="brand"><span><Icon name="branch" size={21} /></span>GitBrain</div>
}

function draftPrompt(){
  try{return inDsh?sessionStorage.getItem('gitbrain:dsh:prompt')||'':''}catch{return ''}
}

export function HomeView({ open, recents }: { open: (prompt: string, files?: Attachment[]) => void; recents: RecentTopic[] }) {
  const [value,setValue]=useState(draftPrompt)
  const [paused,setPaused]=useState(motionPaused)
  const [intro, setIntro] = useState(!paused && !value)
  // Clearing a draft should restore the full hint immediately.
  useEffect(() => {
    if (value || paused) setIntro(false)
  }, [value, paused])
  const [model,setModel]=useState('')
  useEffect(()=>{
    if(!inDsh)return
    const controller=new AbortController()
    fetch('./model',{signal:controller.signal}).then(async r=>{
      if(!r.ok) throw Error()
      const info=await r.json()
      setModel(info.trial?'本地试用 · 预设回答':'dsh · '+info.model+' · 可能计费')
    }).catch(()=>{if(!controller.signal.aborted)setModel('请检查 dsh 配置')})
    return ()=>controller.abort()
  },[])
  useEffect(()=>{
    if(inDsh)try{sessionStorage.setItem('gitbrain:dsh:prompt',value)}catch{}
  },[value])
  const [show, setShow] = useState(false)
  const [index,setIndex]=useState(false)
  const [notice, setNotice] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const composing = useRef(false)
  const caret = useRef<number | null>(null)
  const media = useMedia(field, setValue, inDsh)
  const hasInput = !!(value.trim() || media.files.length)
  const canSubmit = hasInput && !media.busy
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
    if (composing.current || media.busy) return
    if (!hasInput) { setNotice(true); return }
    setNotice(false)
    if(inDsh)try{sessionStorage.removeItem('gitbrain:dsh:prompt')}catch{}
    open(value.trim() || defaultInstruction, media.files)
  }

  function insertNewline() {
    if (composing.current) return
    const node = field.current
    const start = node?.selectionStart ?? value.length
    const end = node?.selectionEnd ?? value.length
    caret.current = start + 1
    setValue(value.slice(0, start) + '\n' + value.slice(end))
  }

  const refuse = notice && !hasInput && !media.busy

  return <div className="home gb-home" onKeyDown={event => {
    if (event.key !== 'Escape' || !show) return
    const inside = !!menu.current && menu.current.contains(document.activeElement)
    setShow(false)
    if (inside) { event.preventDefault(); trigger.current?.focus() }
  }}>
    <PasteBridge />
    {index && <TopicIndex close={()=>setIndex(false)}/>}
    <header>
      <Brand/>
      <div className="recent" ref={menu}>
        <button ref={trigger} type="button" aria-expanded={show} aria-controls="gb-recent-panel"
          onClick={() => setShow(open => !open)}>
          <Icon name="history" />最近话题<Icon name="down" size={14} />
        </button>
        {show && <div className="topics gb-topics" id="gb-recent-panel">
          <section aria-labelledby="gb-recent-mine">
            <h3 className="gb-topics-label" id="gb-recent-mine">你的话题</h3>
            {mine.length === 0
              ? <p className="gb-topics-empty">还没有自己的话题。</p>
              : mine.map(row => <a key={row.id} href={'#' + row.id} title={row.title}>
                <Icon name="page" /><span className="gb-topic-title"><QuotePreview text={row.title} /></span>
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
          {!inDsh && <button type="button" className="topic-index-entry"
            onClick={()=>{setShow(false);trigger.current?.focus();setIndex(true)}}><Icon name="links"/>话题索引</button>}
        </div>}
      </div>
      <button type="button" className="motion-toggle" title={paused?'播放动效':'暂停动效'} aria-label={paused?'播放动效':'暂停动效'} onClick={()=>{saveMotion(!paused);setPaused(!paused)}}>
        <svg viewBox="0 0 20 20" width="17" height="17" fill="currentColor" aria-hidden="true">
          <path d={paused?'M5 3L17 10L5 17Z':'M5 3h3v14H5zm7 0h3v14h-3z'}/>
        </svg>
      </button>
      <DisplaySettings />
    </header>
    <main>
      <Filament quiet={hasInput || media.busy} paused={paused}/>
      <div className="gb-composer">
        <div className="prompt-entry">
          <textarea ref={field} autoFocus rows={1} aria-label="开启话题" aria-placeholder={PROMPT_HINT} aria-describedby="input-help"
            onPaste={inDsh ? undefined : media.paste} enterKeyHint="send" value={value} onChange={event => setValue(event.target.value)}
            onCompositionStart={() => { composing.current = true }}
            onCompositionEnd={() => { composing.current = false }}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                event.preventDefault()
                submitCurrent()
              }
            }} />
          {!value && <span className="prompt-hint" aria-hidden="true" data-intro={intro && !paused} data-paused={paused}>
            <span>{PROMPT_HINT}</span>
          </span>}
        </div>
        {!inDsh && media.shelf}
        <div className="gb-controls input-help" id="input-help">
          {inDsh ? <span className="gb-model" title={model}><i/>{model || 'dsh 默认模型'}</span> : media.buttons}
          <span className="gb-key-send"><kbd>Enter ↵</kbd>发送</span>
          <button type="button" className="gb-button-secondary" aria-label="换行" onPointerDown={event=>event.preventDefault()} onClick={insertNewline}>
            <span aria-hidden="true"><kbd>Shift</kbd> + <kbd>Enter</kbd></span>换行
          </button>
          <button type="button" className="home-send gb-button-primary" aria-label="发送话题" disabled={!canSubmit}
            onPointerDown={event=>event.preventDefault()} onClick={submitCurrent}>
            <Icon name="arrow" size={19}/>
          </button>
        </div>
        <p className="gb-notice" role="status" aria-live="polite">{refuse ? EMPTY_NOTICE : ''}</p>
      </div>
      {mine[0] && <a className="gb-continue" href={'#'+mine[0].id} title={mine[0].title}><Icon name="history" size={16}/>接着写<span>{mine[0].title}</span>→</a>}
      <footer className="gb-footer">
        <button type="button" onClick={()=>open('')} title="从空白文稿开始，不调用模型"><Icon name="pen" size={17}/>空白写作</button>
        <a className="gb-example-link" href="#demo" aria-label="不知道怎么开始？先看示例文稿"><Icon name="board" size={17}/>看示例画布</a>
        {inDsh && <button type="button" onClick={backToChat} title="回聊天选中文字，再点「在 GitBrain 中打开」"><Icon name="chat" size={17}/>去聊天选文</button>}
      </footer>
    </main>
  </div>
}
