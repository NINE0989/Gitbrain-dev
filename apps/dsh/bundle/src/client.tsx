import * as React from 'react'
import {
  EMPTY_SELECTION_MESSAGE,
  ExcerptError,
  TITLE_FALLBACK,
  packSnapshot,
  snapshotSelection,
  type ExcerptSnapshot,
} from './protocol.ts'

const PICK_LABEL = '摘到 GitBrain'
const COPY_ERROR = '没有复制成功。请检查系统剪贴板权限后再试。'
const LIMITS = '只复制选中的文字和会话标题；不包含消息位置，不能跳回原消息，也不会改动聊天。'
const SUCCESS_STEP = '打开 GitBrain，在首页粘贴并核对后导入。想加入已有文稿，请进入那份文稿的画布再粘贴。'
const SUCCESS_NOTE = '聊天内容没有改动。'
const SUCCESS_ANNOUNCEMENT = `已复制摘录，尚未导入。${SUCCESS_STEP}${SUCCESS_NOTE}`
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const STYLES = `
.gbx-pick {
  padding: 5px 10px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xs-13, inherit);
  line-height: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.gbx-pick:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: -2px;
}
@media (hover: hover) {
  .gbx-pick:hover { background: var(--dsw-alias-button-floating-hover); }
}
.gbx-live {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.gbx-dialog {
  position: fixed;
  inset: auto auto clamp(16px, 4vh, 36px) 50%;
  transform: translateX(-50%);
  margin: 0;
  padding: 0;
  width: min(600px, calc(100vw - 32px));
  max-width: none;
  max-height: none;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  overflow: visible;
  pointer-events: auto;
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  box-sizing: border-box;
}
.gbx-dialog::backdrop {
  background: var(--dsw-alias-bg-mask-3, rgba(0, 0, 0, 0.48));
  backdrop-filter: blur(2px);
}
.gbx-card {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  max-height: 82vh;
  max-height: 82dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 22px 24px 20px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 20px;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--dsw-alias-bg-overlay) 24%, var(--dsw-alias-bg-layer-2)),
    var(--dsw-alias-bg-layer-2) 150px
  );
  color: var(--dsw-alias-label-primary);
  box-shadow:
    0 24px 70px color-mix(in srgb, var(--dsw-alias-bg-mask-3) 80%, transparent),
    0 2px 8px color-mix(in srgb, var(--dsw-alias-bg-mask-2) 60%, transparent);
}
.gbx-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-right: 50px;
  min-width: 0;
}
.gbx-mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 11px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-brand-primary);
}
.gbx-mark svg { display: block; width: 24px; height: 24px; }
.gbx-kicker {
  margin: 0 0 2px;
  font-size: 11px;
  line-height: 1.3;
  font-weight: 600;
  letter-spacing: 0.14em;
  color: var(--dsw-alias-label-secondary);
}
.gbx-title {
  margin: 0;
  font-size: 20px;
  line-height: 1.35;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--dsw-alias-label-primary);
  outline: none;
  border-radius: 4px;
}
.gbx-title:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 3px;
}
.gbx-content {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 18px;
  min-height: 0;
  min-width: 0;
}
.gbx-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.gbx-label {
  display: block;
  font-size: 11.5px;
  line-height: 1.4;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--dsw-alias-label-secondary);
}
.gbx-session {
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 1.55;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.gbx-excerpt {
  display: block;
  box-sizing: border-box;
  margin: 0;
  padding: 14px 16px;
  max-height: 36vh;
  max-height: 36dvh;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  border: 1px solid var(--dsw-alias-border-l1);
  border-left: 3px solid var(--dsw-alias-brand-primary);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.75;
  letter-spacing: 0.01em;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
  user-select: text;
  cursor: text;
}
.gbx-excerpt:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.gbx-limits {
  margin: 0;
  font-size: 12px;
  line-height: 1.65;
  color: var(--dsw-alias-label-secondary);
}
.gbx-alert {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 42%, var(--dsw-alias-border-l2));
  border-left: 3px solid var(--dsw-alias-state-error-primary);
  border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.gbx-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}
.gbx-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-height: 44px;
  min-width: 84px;
  padding: 0 18px;
  border: 1px solid transparent;
  border-radius: 11px;
  font: inherit;
  font-size: 14px;
  line-height: 1.3;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.gbx-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.gbx-btn-secondary {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}
@media (hover: hover) {
  .gbx-btn-secondary:hover:not(:disabled) { background: var(--dsw-alias-button-ghost-active-fill); }
  .gbx-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
}
.gbx-btn-primary {
  min-width: 132px;
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-inverted);
}
.gbx-btn:disabled { cursor: default; }
.gbx-btn-secondary:disabled { opacity: 0.55; }
.gbx-btn-primary:disabled { opacity: 0.72; }
.gbx-close {
  position: absolute;
  top: 10px;
  right: 10px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.gbx-close:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.gbx-close:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 1px;
}
.gbx-close:disabled { opacity: 0.4; cursor: default; }
.gbx-success {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 18px;
  min-width: 0;
}
.gbx-success-lead {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.gbx-check {
  display: grid;
  place-items: center;
  flex: none;
  width: 25px;
  height: 25px;
  margin-top: 1px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent);
  color: var(--dsw-alias-state-success-primary);
}
.gbx-check svg { display: block; width: 17px; height: 17px; }
.gbx-success p { margin: 0; }
.gbx-success-step {
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 1.75;
}
.gbx-success-note {
  padding-left: 37px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 1.65;
}
.gbx-success .gbx-actions { margin-top: 4px; }
.gbx-notice {
  position: fixed;
  left: 50%;
  bottom: clamp(18px, 5vh, 44px);
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  width: max-content;
  max-width: min(520px, calc(100vw - 32px));
  padding: 10px 10px 10px 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-toast-bg);
  color: var(--dsw-alias-toast-label);
  box-shadow: 0 14px 40px color-mix(in srgb, var(--dsw-alias-bg-mask-3) 72%, transparent);
  font-size: 13px;
  line-height: 1.55;
  pointer-events: auto;
}
.gbx-notice > span { min-width: 0; overflow-wrap: anywhere; }
.gbx-notice-close {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  opacity: 0.82;
  cursor: pointer;
}
.gbx-notice-close:hover { opacity: 1; }
.gbx-notice-close:focus-visible {
  outline: 2px solid var(--dsw-alias-toast-action);
  outline-offset: 1px;
}
@media (max-width: 520px) {
  .gbx-dialog {
    left: 0;
    right: 0;
    bottom: 0;
    width: 100vw;
    transform: none;
  }
  .gbx-dialog::backdrop { backdrop-filter: blur(1px); }
  .gbx-card {
    width: 100%;
    max-height: 82vh;
    max-height: 82dvh;
    padding: 20px 18px calc(16px + env(safe-area-inset-bottom, 0px));
    border-left: 0;
    border-right: 0;
    border-bottom: 0;
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -18px 54px color-mix(in srgb, var(--dsw-alias-bg-mask-3) 72%, transparent);
  }
  .gbx-excerpt { max-height: 30vh; max-height: 30dvh; }
  .gbx-actions {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 10px;
  }
  .gbx-btn { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .gbx-btn { transition: none; }
}
@media (forced-colors: active) {
  .gbx-card, .gbx-excerpt, .gbx-btn, .gbx-close, .gbx-notice {
    border: 1px solid CanvasText;
  }
  .gbx-btn-primary { background: ButtonFace; color: ButtonText; }
  .gbx-mark, .gbx-check { border: 1px solid CanvasText; }
}
`

type ReviewPhase = 'review' | 'copying' | 'error' | 'success'
type ReviewState = Readonly<{
  snapshot: ExcerptSnapshot
  phase: ReviewPhase
  trigger: HTMLElement | null
}>
type NoticeState = Readonly<{ message: string }>
type CaptureState = Readonly<{ review: ReviewState | null; notice: NoticeState | null }>

const EMPTY_STATE: CaptureState = { review: null, notice: null }
const listeners = new Set<() => void>()
let state: CaptureState = EMPTY_STATE
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let focusFrame: number | undefined
let copyAttempt = 0

function emit(next: CaptureState) {
  state = next
  for (const listener of Array.from(listeners)) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function getState() { return state }

function clearNoticeTimer() {
  if (noticeTimer !== undefined) {
    clearTimeout(noticeTimer)
    noticeTimer = undefined
  }
}

function clearFocusFrame() {
  if (focusFrame !== undefined && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(focusFrame)
    focusFrame = undefined
  }
}

function publishNotice(message: string) {
  clearNoticeTimer()
  const value: NoticeState = { message }
  emit({ review: null, notice: value })
  noticeTimer = setTimeout(() => {
    noticeTimer = undefined
    if (state.notice === value) emit({ ...state, notice: null })
  }, 6500)
}

function dismissNotice() {
  clearNoticeTimer()
  if (state.notice) emit({ ...state, notice: null })
}

function openReview(snapshot: ExcerptSnapshot) {
  clearNoticeTimer()
  clearFocusFrame()
  copyAttempt += 1
  const trigger = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null
  emit({ review: { snapshot, phase: 'review', trigger }, notice: null })
}

function closeReview() {
  const current = state.review
  if (!current || current.phase === 'copying') return
  clearNoticeTimer()
  clearFocusFrame()
  copyAttempt += 1
  const trigger = current.trigger
  emit(EMPTY_STATE)
  // The host removes the selection pill as soon as the snapshot is taken.
  // Only restore focus when that original control still exists; never guess another target.
  if (!trigger?.isConnected) return
  focusFrame = requestAnimationFrame(() => {
    focusFrame = undefined
    if (!state.review && trigger.isConnected) {
      try { trigger.focus({ preventScroll: true }) } catch { /* The control may have become disabled. */ }
    }
  })
}

function resetStore() {
  clearNoticeTimer()
  clearFocusFrame()
  copyAttempt += 1
  state = EMPTY_STATE
}

function fallbackCopy(text: string): boolean {
  let exec: ((commandId: string) => boolean) | undefined
  try {
    if (typeof document.execCommand === 'function') exec = document.execCommand.bind(document)
  } catch { return false }
  if (!exec) return false
  const focused = document.activeElement
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.tabIndex = -1
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '-9999px'
  area.style.opacity = '0'
  try {
    // A modal dialog makes everything outside it inert, including a temporary
    // textarea appended to body. Keep the fallback inside the open top-layer
    // dialog so select() and execCommand('copy') operate on the real payload.
    const host = document.querySelector('dialog[open]') ?? document.body
    host.appendChild(area)
    area.focus({ preventScroll: true })
    area.select()
    area.setSelectionRange(0, text.length)
    return exec('copy') === true
  } catch {
    return false
  } finally {
    area.remove()
    if (focused instanceof HTMLElement && focused.isConnected) {
      try { focused.focus({ preventScroll: true }) } catch { /* The original control may be disabled. */ }
    }
  }
}

async function copyReview() {
  const current = state.review
  if (!current || current.phase === 'copying' || current.phase === 'success') return
  const attempt = ++copyAttempt
  const snapshot = current.snapshot
  emit({ review: { ...current, phase: 'copying' }, notice: null })
  let payload: string
  try {
    payload = packSnapshot(snapshot)
  } catch {
    const latest = state.review
    if (attempt === copyAttempt && latest?.snapshot === snapshot && latest.phase === 'copying') {
      emit({ review: { ...latest, phase: 'error' }, notice: null })
    }
    return
  }
  let copied = false
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(payload)
        copied = true
      } catch { copied = false }
    }
    if (!copied) copied = fallbackCopy(payload)
  } catch {
    copied = false
  }
  const latest = state.review
  if (attempt !== copyAttempt || !latest || latest.snapshot !== snapshot || latest.phase !== 'copying') return
  emit({ review: { ...latest, phase: copied ? 'success' : 'error' }, notice: null })
}

function BrandMark() {
  return (
    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M4 8.5c5-2 9 2 14-.5 2-1 4-1 6-1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
      <path d="M4 14c4-1.8 8 1.6 12-.2 3-1.1 5-1.1 8-.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
      <path d="M4 19.5c3-1 6 .7 9-.1 2.2-.5 4-.2 6 .3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".55"/>
    </svg>
  )
}

function CloseGlyph() {
  return (
    <svg viewBox="0 0 18 18" width="17" height="17" fill="none" aria-hidden="true">
      <path d="m4.5 4.5 9 9m0-9-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
    </svg>
  )
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="m4.5 10.2 3.5 3.4 7.5-7.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

function CaptureNotice({ message }: { message: string }) {
  return (
    <>
      <style data-gb-capture-style="">{STYLES}</style>
      <div className="gbx-notice" role="alert" data-gb-capture-notice="">
        <span>{message}</span>
        <button type="button" className="gbx-notice-close" aria-label="关闭提示" onClick={dismissNotice}>
          <CloseGlyph/>
        </button>
      </div>
    </>
  )
}

function CaptureReview({ review }: { review: ReviewState }) {
  const dialogRef = React.useRef<HTMLDialogElement | null>(null)
  const headingRef = React.useRef<HTMLHeadingElement | null>(null)
  const retryRef = React.useRef<HTMLButtonElement | null>(null)
  const baseId = React.useId()
  const titleId = `${baseId}-title`
  const limitsId = `${baseId}-limits`
  const successId = `${baseId}-success`
  const excerptLabelId = `${baseId}-excerpt`
  const { snapshot, phase } = review
  const copying = phase === 'copying'
  const success = phase === 'success'

  React.useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) {
      try {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal()
          dialog.setAttribute('data-gb-capture-mode', 'modal')
        } else {
          dialog.setAttribute('open', '')
          dialog.setAttribute('data-gb-capture-mode', 'fallback')
        }
      } catch {
        dialog.setAttribute('open', '')
        dialog.setAttribute('data-gb-capture-mode', 'fallback')
      }
    }
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [snapshot])

  React.useEffect(() => {
    if (phase === 'error') retryRef.current?.focus({ preventScroll: true })
    else headingRef.current?.focus({ preventScroll: true })
  }, [phase])

  React.useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const dialog = dialogRef.current
      if (!dialog?.open) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeReview()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(element =>
        !element.hasAttribute('disabled') && element.getClientRects().length > 0)
      if (!focusable.length) {
        event.preventDefault()
        headingRef.current?.focus({ preventScroll: true })
        return
      }
      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      const active = document.activeElement
      if (!(active instanceof HTMLElement) || !dialog.contains(active) || active === headingRef.current) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus({ preventScroll: true })
        return
      }
      const index = focusable.indexOf(active)
      if (index === -1) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus({ preventScroll: true })
      } else if (event.shiftKey && index === 0) {
        event.preventDefault()
        last.focus({ preventScroll: true })
      } else if (!event.shiftKey && index === focusable.length - 1) {
        event.preventDefault()
        first.focus({ preventScroll: true })
      }
    }
    document.addEventListener('keydown', keydown, true)
    return () => document.removeEventListener('keydown', keydown, true)
  }, [])

  return (
    <>
      <style data-gb-capture-style="">{STYLES}</style>
      <dialog
        ref={dialogRef}
        className="gbx-dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={success ? successId : limitsId}
        aria-busy={copying ? true : undefined}
        data-gb-capture-overlay=""
        data-phase={phase}
        onCancel={event => {
          event.preventDefault()
          closeReview()
        }}
        onClick={event => {
          if (event.target === event.currentTarget) closeReview()
        }}
      >
        <div className="gbx-card">
          <header className="gbx-head">
            <span className="gbx-mark"><BrandMark/></span>
            <div>
              <p className="gbx-kicker">摘录校样</p>
              <h2
                ref={headingRef}
                id={titleId}
                className="gbx-title"
                tabIndex={-1}
                data-gb-capture-heading=""
              >{success ? '已复制摘录，尚未导入' : '核对摘录'}</h2>
            </div>
          </header>
          <div className="gbx-live" role="status" aria-live="polite" aria-atomic="true">
            {success ? SUCCESS_ANNOUNCEMENT : ''}
          </div>
          {success ? (
            <div className="gbx-success" data-gb-capture-success="">
              <div className="gbx-success-lead">
                <span className="gbx-check"><CheckGlyph/></span>
                <p className="gbx-success-step" id={successId}>{SUCCESS_STEP}</p>
              </div>
              <p className="gbx-success-note">{SUCCESS_NOTE}</p>
              <div className="gbx-actions">
                <button
                  type="button"
                  className="gbx-btn gbx-btn-primary"
                  data-gb-capture-complete=""
                  onClick={closeReview}
                >完成</button>
              </div>
            </div>
          ) : (
            <>
              <div className="gbx-content">
                <div className="gbx-field">
                  <span className="gbx-label">会话标题</span>
                  <div className="gbx-session" data-gb-capture-title="">{snapshot.title}</div>
                </div>
                <div className="gbx-field">
                  <span className="gbx-label" id={excerptLabelId}>选文原文</span>
                  <pre
                    className="gbx-excerpt"
                    tabIndex={0}
                    aria-labelledby={excerptLabelId}
                    data-gb-capture-text=""
                  >{snapshot.text}</pre>
                </div>
                <p className="gbx-limits" id={limitsId}>{LIMITS}</p>
                {phase === 'error' && (
                  <div className="gbx-alert" role="alert" data-gb-capture-alert="">{COPY_ERROR}</div>
                )}
              </div>
              <div className="gbx-actions">
                <button
                  type="button"
                  className="gbx-btn gbx-btn-secondary"
                  disabled={copying}
                  data-gb-capture-cancel=""
                  onClick={closeReview}
                >取消</button>
                <button
                  ref={retryRef}
                  type="button"
                  className="gbx-btn gbx-btn-primary"
                  disabled={copying}
                  aria-busy={copying ? true : undefined}
                  data-gb-capture-copy=""
                  onClick={() => { void copyReview() }}
                >{copying ? '正在复制…' : phase === 'error' ? '再试一次' : '复制摘录'}</button>
              </div>
            </>
          )}
          <button
            type="button"
            className="gbx-close"
            aria-label="关闭"
            disabled={copying}
            data-gb-capture-close=""
            onClick={closeReview}
          >
            <CloseGlyph/>
          </button>
        </div>
      </dialog>
    </>
  )
}

function CaptureOverlay() {
  const current = React.useSyncExternalStore(subscribe, getState, getState)
  if (current.review) return <CaptureReview review={current.review}/>
  if (current.notice) return <CaptureNotice message={current.notice.message}/>
  return null
}

type SessionSummary = Readonly<{ displayTitle?: unknown; title?: unknown }>
type SessionsState = Readonly<{ byId?: Readonly<Record<string, SessionSummary | undefined>> }>
type UseSessions = <T>(selector: (state: SessionsState) => T) => T

type SelectionProps = {
  readText: () => string | null
  clearSelection: () => void
  dismiss: () => void
  sessionId?: string
  useSessions: UseSessions
}

function CapturePick({ readText, clearSelection, dismiss, sessionId, useSessions }: SelectionProps) {
  const title = useSessions(sessions => {
    const session = sessions?.byId?.[sessionId ?? '']
    return session?.displayTitle ?? session?.title ?? TITLE_FALLBACK
  })

  function pick() {
    if (getState().review) return
    let snapshot: ExcerptSnapshot
    try {
      snapshot = snapshotSelection(readText, sessionId ?? '', title)
    } catch (error) {
      publishNotice(error instanceof ExcerptError ? error.message : EMPTY_SELECTION_MESSAGE)
      return
    }
    // Opening before clearing lets the host collapse its pill without losing the frozen proof.
    openReview(snapshot)
    try { clearSelection() } catch { /* The host may already have cleared it. */ }
    try { dismiss() } catch { /* The host may already have dismissed it. */ }
  }

  return (
    <>
      <style data-gb-capture-style="">{STYLES}</style>
      <button
        type="button"
        className="gbx-pick"
        data-gb-capture-pick=""
        onPointerDown={event => { event.preventDefault() }}
        onClick={pick}
      >{PICK_LABEL}</button>
    </>
  )
}

type ClientContext = {
  slots: {
    inject(key: string, callback: () => () => void): () => void
    register(
      options: { name: string; id: string; order?: number; label?: string },
      component: React.ComponentType<any>,
    ): () => void
  }
  effect(callback: () => () => void, label?: string): () => void
}

export const inject = ['slots']

export function apply(ctx: ClientContext) {
  const disposeSelection = ctx.slots.inject('conversation.chat.selection-actions', () =>
    ctx.slots.register({
      name: 'conversation.chat.selection-actions',
      id: 'gitbrain.capture.selection',
      order: 100,
      label: PICK_LABEL,
    }, CapturePick))
  const disposeOverlay = ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register({
      name: 'shell.overlay',
      id: 'gitbrain.capture.overlay',
      order: 100,
    }, CaptureOverlay))
  ctx.effect(() => () => {
    disposeSelection()
    disposeOverlay()
    resetStore()
  })
}
