/** Each host owns its document IDs and revision tokens. */
export type Snapshot = Readonly<{ id: string; revision: string; text: string }>
export type Material = Readonly<{ id: string; label: string; text: string }>
export type Target = Readonly<{
  base: Snapshot
  from: number
  to: number
  original: string
}>
export type Proposal = Readonly<{
  target: Target
  replacement: string
  sources: readonly Material[]
}>

/** The host must read the latest snapshot and call resolveChange inside its write boundary. */
export interface DocumentHost {
  commit(reviewed: Proposal): Promise<Snapshot>
}

export class Conflict extends Error {
  constructor() {
    super('原稿已变化，请重新选择目标并核对改稿。')
  }
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

// UI offsets use UTF-16. Stored ranges use Unicode code points, [from, to).
export function select(base: Snapshot, start: number, end: number): Target {
  const segments = graphemes.segment(base.text)
  const boundary = (n: number) => Number.isSafeInteger(n) && n >= 0 &&
    (n === base.text.length || segments.containing(n)?.index === n)
  if (start >= end || !boundary(start) || !boundary(end)) {
    throw new RangeError('请选取完整且非空的文字。')
  }
  const original = base.text.slice(start, end)
  const from = Array.from(base.text.slice(0, start)).length
  return { base: { ...base }, original, from, to: from + Array.from(original).length }
}

export function propose(target: Target, replacement: string, sources: readonly Material[] = []): Proposal {
  if (replacement === target.original) throw new Error('内容没有变化。')
  return { target, replacement, sources: sources.map(source => ({ ...source })) }
}

export function resolveChange(current: Snapshot, proposal: Proposal) {
  const { target: { base, from, to, original }, replacement } = proposal
  if (current.id !== base.id || current.revision !== base.revision || current.text !== base.text) {
    throw new Conflict()
  }
  const points = Array.from(current.text)
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 ||
      to > points.length || from >= to) throw new Conflict()
  const start = points.slice(0, from).join('').length
  const end = start + points.slice(from, to).join('').length
  if (select(current, start, end).original !== original) throw new Conflict()
  if (replacement === original) throw new Error('内容没有变化。')
  return { start, end, replacement,
    text: current.text.slice(0, start) + replacement + current.text.slice(end) }
}
