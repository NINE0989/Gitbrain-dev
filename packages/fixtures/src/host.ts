import { checkReview, sameContext, type Confirm, type DocumentHost, type DocumentVersion,
  type Proposal, type Receipt, type ReviewPort, type ReviewState } from '@gitbrain/core/v1'

function sameReview(a: Proposal, b: Proposal) {
  const x = a.target, y = b.target
  if (a.originalDraft !== b.originalDraft || a.origin !== b.origin || a.attemptId !== b.attemptId ||
      !sameContext(a.basis, b.basis) || x.documentId !== y.documentId ||
      x.documentRevision !== y.documentRevision || x.blockId !== y.blockId ||
      x.blockRevision !== y.blockRevision) return false
  if (x.kind === 'insert-after') return y.kind === 'insert-after' && x.anchorText === y.anchorText
  return y.kind === 'replace' && x.range.from === y.range.from && x.range.to === y.range.to &&
    x.range.original === y.range.original
}

function sameCommand(a: Confirm, b: Confirm) {
  return a.operationId === b.operationId && a.documentId === b.documentId &&
    a.documentRevision === b.documentRevision && a.proposalId === b.proposalId &&
    a.proposalRevision === b.proposalRevision
}

// Single-document reference adapter for M0. Not durable and not an authorization layer.
export function reviewHarness(initial: ReviewState) {
  const state = { ...structuredClone(initial) }
  let head = state.head
  let proposal: Proposal | undefined
  const used = new Set<string>()
  const log = new Map<string, { receipt: Receipt; proposal: Proposal }>()
  const review: ReviewPort = {
    async stage(next) {
      if (!sameContext(next.basis, state.context) || used.has(next.id) ||
          next.basis.documentRevision !== head.revision) return 'stale'
      if (!proposal) {
        if (next.revision !== 1) return 'stale'
      } else if (proposal.id !== next.id || proposal.revision + 1 !== next.revision ||
          !sameReview(proposal, next)) return 'stale'
      // A revision only changes the replacement. Changing the target/basis requires a new ID.
      proposal = proposal
        ? { ...proposal, revision: next.revision, replacement: next.replacement }
        : structuredClone(next)
      return 'staged'
    },
    async discard(id, revision) {
      if (!proposal || proposal.id !== id || proposal.revision !== revision) return 'stale'
      used.add(id)
      proposal = undefined
      return 'discarded'
    }
  }

  const host: DocumentHost = {
    async read() { return structuredClone(head) },
    async receipt(id) { return structuredClone(log.get(id)?.receipt ?? null) },
    async commit(command) {
      const entry = log.get(command.operationId)
      if (entry) {
        if (!sameCommand(command, entry.receipt.confirmation)) {
          return { status: 'conflict', code: 'operation-reused' }
        }
        return { status: 'replayed', receipt: structuredClone(entry.receipt), head: structuredClone(head) }
      }
      if (!proposal) return { status: 'conflict', code: 'review-changed' }
      const code = checkReview({ ...state, head }, proposal, command)
      if (code) return { status: 'conflict', code }

      const { target, replacement } = proposal
      const blocks = [...head.blocks]
      const i = blocks.findIndex(b => b.id === target.blockId)
      const b = blocks[i]!
      if (target.kind === 'replace') {
        const chars = Array.from(b.text)
        const { from, to } = target.range
        const text = chars.slice(0, from).join('') + replacement + chars.slice(to).join('')
        blocks[i] = { ...b, revision: b.revision + 1, text }
      } else {
        let id = 'new-' + proposal.id
        while (blocks.some(block => block.id === id)) id += '-next'
        blocks.splice(i + 1, 0, { id, revision: 1, kind: 'paragraph', text: replacement })
      }
      const revision = head.revision + '+1'
      const next: DocumentVersion = { schemaVersion: 1, documentId: head.documentId, title: head.title,
        revision, parentRevision: head.revision, blocks }
      const receipt = { confirmation: structuredClone(command), committedRevision: revision }
      log.set(command.operationId, { receipt, proposal })
      used.add(proposal.id)
      proposal = undefined
      head = next
      state.context = { ...state.context, documentRevision: revision }
      return { status: 'committed', receipt: structuredClone(receipt), head: structuredClone(head) }
    }
  }
  return {
    host, review,
    provenance(operationId: string) { return structuredClone(log.get(operationId)?.proposal) },
    // Test controls simulate edits between the displayed preview and confirmation.
    observe(update: Partial<Omit<ReviewState, 'head'>>) {
      Object.assign(state, structuredClone(update))
    }
  }
}
