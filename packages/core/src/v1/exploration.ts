import type { BlockRef, Range } from './document.ts'

export type Question = Readonly<{
  id: string
  documentId: string
  branchId: string
  prompt: string
  parent: null | Readonly<{ questionId: string; attemptId: string; excerpt?: Range }>
  anchor?: BlockRef & Readonly<{ range: Range }>
}>

export type AnswerAttempt = Readonly<{
  id: string
  questionId: string
  status: 'running' | 'complete' | 'stopped' | 'failed'
  text: string
  context: ContextSnapshot
}>

// Source IDs are unique within a document, including the part/attempt, never a display title.
export type Source = Readonly<{
  sourceId: string
  documentId: string
  revision: string
  kind: 'block' | 'answer' | 'card' | 'manual'
  text: string
}>

export type Excerpt = Readonly<{
  id: string
  revision: number
  documentId: string
  sourceId: string
  sourceRevision: string
  range: Range
}>

// Distinct from the question tree, layout groups and decision dependencies.
export type ContextEdge = Readonly<{
  id: string
  documentId: string
  fromSourceId: string
  toSourceId: string
  cut: boolean
  scope: 'direct' | 'ancestors'
  excerpt?: Excerpt
}>

export type ContextSnapshot = Readonly<{
  documentId: string
  documentRevision: string
  sessionId: string
  branchId: string
  contextRevision: number
  materials: readonly Excerpt[]
  decisions: readonly Readonly<{ id: string; revision: number }>[]
}>

// The current source must never be used to relabel an older excerpt.
export function sourceStatus(item: Excerpt, current?: Source) {
  if (!current || item.documentId !== current.documentId ||
      item.sourceId !== current.sourceId) return 'missing'
  if (item.sourceRevision !== current.revision) return 'changed'
  const { from, to, original } = item.range
  const chars = Array.from(current.text)
  return Number.isSafeInteger(from) && Number.isSafeInteger(to) &&
    from >= 0 && from < to && to <= chars.length &&
    chars.slice(from, to).join('') === original ? 'current' : 'changed'
}

export function copyContext(c: ContextSnapshot): ContextSnapshot {
  return { ...c, materials: c.materials.map(m => ({ ...m, range: { ...m.range } })),
    decisions: c.decisions.map(d => ({ ...d })) }
}

export function sameContext(a: ContextSnapshot, b: ContextSnapshot): boolean {
  return a.documentId === b.documentId && a.documentRevision === b.documentRevision &&
    a.sessionId === b.sessionId && a.branchId === b.branchId &&
    a.contextRevision === b.contextRevision &&
    a.materials.length === b.materials.length && a.materials.every((m, i) => {
      const n = b.materials[i]
      return n && m.documentId === a.documentId && n.documentId === a.documentId &&
        m.id === n.id && m.revision === n.revision && m.sourceId === n.sourceId &&
        m.sourceRevision === n.sourceRevision && m.range.from === n.range.from &&
        m.range.to === n.range.to && m.range.original === n.range.original
    }) &&
    a.decisions.length === b.decisions.length && a.decisions.every((d, i) =>
      d.id === b.decisions[i]?.id && d.revision === b.decisions[i]?.revision)
}
