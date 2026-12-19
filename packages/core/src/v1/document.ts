import { select } from '../index.ts'

export type Block = Readonly<{
  id: string
  revision: number
  kind: 'paragraph' | 'heading' | 'list-item'
  text: string
}>

export type DocumentVersion = Readonly<{
  schemaVersion: 1
  documentId: string
  revision: string
  parentRevision: string | null
  restoredFrom?: string
  title: string
  blocks: readonly Block[]
}>

export type BlockRef = Readonly<{
  documentId: string
  documentRevision: string
  blockId: string
  blockRevision: number
}>

// Persisted ranges are half-open Unicode code point offsets within one block.
export type Range = Readonly<{ from: number; to: number; original: string }>
export type EditTarget = BlockRef & (
  | Readonly<{ kind: 'replace'; range: Range }>
  | Readonly<{ kind: 'insert-after'; anchorText: string }>
)

export type Draft = Readonly<{
  documentId: string
  baseRevision: string
  sessionId: string
  sequence: number
  title: string
  blocks: readonly Block[]
}>

export function targetFor(doc: DocumentVersion, blockId: string,
  selection?: { startUTF16: number; endUTF16: number }): EditTarget {
  const block = doc.blocks.find(b => b.id === blockId)
  if (!block) throw new RangeError('Unknown block')
  const ref = { documentId: doc.documentId, documentRevision: doc.revision,
    blockId, blockRevision: block.revision }
  if (!selection) return { ...ref, kind: 'insert-after', anchorText: block.text }
  const { from, to, original } = select(
    { id: blockId, revision: doc.revision, text: block.text },
    selection.startUTF16, selection.endUTF16)
  return { ...ref, kind: 'replace', range: { from, to, original } }
}

export function targetMatches(doc: DocumentVersion, target: EditTarget): boolean {
  if (doc.documentId !== target.documentId || doc.revision !== target.documentRevision) return false
  const b = doc.blocks.find(block => block.id === target.blockId)
  if (!b || b.revision !== target.blockRevision) return false
  if (target.kind === 'insert-after') return b.text === target.anchorText
  const { from, to, original } = target.range
  const points = Array.from(b.text)
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
      from < 0 || from >= to || to > points.length) return false
  try {
    // Recheck grapheme boundaries even when offsets came from a saved preview.
    const verified = targetFor(doc, b.id, {
      startUTF16: points.slice(0, from).join('').length,
      endUTF16: points.slice(0, to).join('').length
    })
    return verified.kind === 'replace' && verified.range.original === original
  } catch (error) {
    if (error instanceof RangeError) return false
    throw error
  }
}
