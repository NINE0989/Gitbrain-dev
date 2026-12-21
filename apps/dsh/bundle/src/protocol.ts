import {pack, selection} from '@gitbrain/bridge'

export const TEXT_LIMIT = 32_000
export const TITLE_LIMIT = 300
export const TITLE_FALLBACK = 'DSH 摘录'
export const EMPTY_SELECTION_MESSAGE = '没有读到可复制的选区。请在聊天里重新选中文字。'
export const LONG_SELECTION_MESSAGE = '选中的文字超过 32,000 个字符，请缩短选区后再试。'

export type ExcerptErrorCode = 'empty' | 'too-long'

export class ExcerptError extends Error {
  readonly code: ExcerptErrorCode

  constructor(code: ExcerptErrorCode, message: string) {
    super(message)
    this.name = 'ExcerptError'
    this.code = code
  }
}

export type ExcerptSnapshot = Readonly<{
  sessionId: string
  title: string
  text: string
}>

/** Keep the title inside the bridge's UTF-16 limit without cutting a surrogate pair. */
export function normalizeSessionTitle(value: unknown): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) return TITLE_FALLBACK
  let end = Math.min(trimmed.length, TITLE_LIMIT)
  if (end < trimmed.length && end > 0) {
    const code = trimmed.charCodeAt(end - 1)
    if (code >= 0xd800 && code <= 0xdbff) end -= 1
  }
  return trimmed.slice(0, end).trim() || TITLE_FALLBACK
}

export function createSnapshot(input: {
  sessionId?: unknown
  title?: unknown
  text?: unknown
}): ExcerptSnapshot {
  const rawText = typeof input.text === 'string' ? input.text : ''
  if (!rawText.trim()) throw new ExcerptError('empty', EMPTY_SELECTION_MESSAGE)
  if (rawText.length > TEXT_LIMIT) throw new ExcerptError('too-long', LONG_SELECTION_MESSAGE)
  const title = normalizeSessionTitle(input.title)
  // Validate with the same function the Web receiver uses. This preserves its
  // pre-trim length rule and returns canonical, trimmed title/text fields.
  const value = selection({version: 1, title, text: rawText})
  return Object.freeze({
    sessionId: typeof input.sessionId === 'string' ? input.sessionId : '',
    title: value.title,
    text: value.text,
  })
}

/** Read the current selection exactly once and freeze it. No value is cached across clicks. */
export function snapshotSelection(
  readText: () => string | null,
  sessionId: unknown,
  title: unknown,
): ExcerptSnapshot {
  const text = readText()
  return createSnapshot({sessionId, title, text})
}

/** Delegate serialization to the shared bridge so the copied wire format cannot drift. */
export function packSnapshot(snapshot: ExcerptSnapshot): string {
  return pack({version: 1, title: snapshot.title, text: snapshot.text})
}
