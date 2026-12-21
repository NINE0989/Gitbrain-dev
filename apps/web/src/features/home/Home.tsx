import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DisplaySettings } from '../../DisplaySettings.tsx'
import { Icon } from '../../icons.tsx'
import { PasteBridge } from '../bridge/PasteBridge.tsx'
import { QuotePreview } from '../document/QuotePreview.tsx'
import './home.css'

export type RecentTopic = { id: string; title: string; time: number }

const DEMO_TITLE = 'GitBrain 产品方案'
const EMPTY_NOTICE = '先写下一句，再开始起稿。'

/** The 32-strand ink pulse. Kept static in character; a slow breath lives in CSS. */
export function Wave({ id = 'ink' }: { id?: string }) {
  return <svg className="wave" viewBox="0 0 340 112" fill="none" aria-hidden="true" focusable="false">
    <defs><linearGradient id={id} x1="0%" x2="100%">
      <stop stopColor="#9b958a" stopOpacity="0" /><stop offset=".25" stopColor="#8c867b" />
      <stop offset=".52" stopColor="#3c3832" /><stop offset=".78" stopColor="#8c867b" />
      <stop offset="1" stopColor="#9b958a" stopOpacity="0" />
    </linearGradient></defs>
    {Array.from({ length: 32 }, (_, i) => {
      const t = i / 31
      return <path key={i} stroke={`url(#${id})`} strokeWidth=".95" strokeOpacity=".63"
        d={`M0 ${64 - t * 15} C65 ${65 + t * 16} 75 ${-84 + t * 185} 162 ${52 + t * 15} S260 ${48 - 117 * t} 340 ${54 + t * 16}`} />
    })}
  </svg>
}

/**
 * The home paper. The empty state is an invitation; once there is a character the
 * textarea takes over the same column from its first line, so the wave and header
 * never move when the draft grows.
 */
export function HomeView({ open, recents }: { open: (prompt: string) => void; recents: RecentTopic[] }) {
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  const [notice, setNotice] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const composing = useRef(false)
  const caret = useRef<number | null>(null)
  const canSubmit = value.trim().length > 0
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
    const prompt = value.trim()
    if (!prompt) { setNotice(true); return }
    setNotice(false)
    open(prompt)
  }

  function insertNewline() {
    if (composing.current) return
    const node = field.current
    const start = node?.selectionStart ?? value.length
    const end = node?.selectionEnd ?? value.length
    caret.current = start + 1
    setValue(value.slice(0, start) + '\n' + value.slice(end))
  }

  const refuse = notice && !canSubmit

  return <div className="home gb-home" onKeyDown={event => {
    if (event.key !== 'Escape' || !show) return
    const inside = !!menu.current && menu.current.contains(document.activeElement)
    setShow(false)
    if (inside) { event.preventDefault(); trigger.current?.focus() }
  }}>
    <PasteBridge />
    <header>
      <div className="brand"><span><Icon name="branch" size={21} /></span>GitBrain</div>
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
        </div>}
      </div>
      <DisplaySettings />
    </header>
    <main>
      <Wave />
      <div className="prompt-entry">
        <textarea ref={field} autoFocus rows={1} aria-label="开启话题" aria-describedby="gb-promise"
          enterKeyHint="enter" value={value} onChange={event => setValue(event.target.value)}
          onCompositionStart={() => { composing.current = true }}
          onCompositionEnd={() => { composing.current = false }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
              event.preventDefault()
              submitCurrent()
            }
          }} />
        {!value && <span className="prompt-hint" aria-hidden="true">
          <span className="gb-nowrap">写下一句，</span><span className="gb-nowrap">起一份可改的稿</span>
        </span>}
      </div>
      <p className="gb-promise" id="gb-promise"><span className="gb-clause">GitBrain 会先写出一份<strong className="gb-nowrap">初稿</strong>，</span><span className="gb-clause">你能改，也能接着问。</span></p>
      <div className="gb-controls">
        {canSubmit
          ? <div className="gb-actions" role="group" aria-label="起稿操作">
            <button type="button" className="gb-button gb-button-primary"
              onPointerDown={event => event.preventDefault()} onClick={submitCurrent}>
              开始起稿<kbd aria-hidden="true">Enter ↵</kbd>
            </button>
            <button type="button" className="gb-button gb-button-secondary"
              onPointerDown={event => event.preventDefault()} onClick={insertNewline}>
              换行<kbd aria-hidden="true">Shift + Enter</kbd>
            </button>
          </div>
          : refuse ? null
            : <>
              <p className="gb-keyhint">
                <span><kbd>Enter ↵</kbd>开始起稿</span>
                <span><kbd>Shift</kbd> + <kbd>Enter</kbd>换行</span>
              </p>
              <p className="gb-touch-hint">输入后可用「换行」和「开始起稿」</p>
            </>}
        <p className="gb-notice" role="status" aria-live="polite" aria-atomic="true">{refuse ? EMPTY_NOTICE : ''}</p>
      </div>
      <footer className="gb-footer">
        <div className="gb-dsh-note">
          <p className="gb-dsh-title">从 dsh 带回一句</p>
          <p className="gb-dsh-copy">在聊天里选中一句 → 摘到 GitBrain → 回到这里粘贴、核对。</p>
        </div>
        <a className="gb-example-link" href="#demo">不知道怎么开始？先看示例文稿</a>
      </footer>
    </main>
  </div>
}
