import { targetMatches, type DocumentVersion, type EditTarget } from './document.ts'
import { copyContext, sameContext, sourceStatus, type ContextSnapshot, type Source } from './exploration.ts'

export type Candidate = Readonly<{
  attemptId: string
  context: ContextSnapshot
  text: string
}>

export type Proposal = Readonly<{
  id: string
  revision: number
  target: EditTarget
  basis: ContextSnapshot
  origin: 'manual' | 'assembled' | 'model'
  attemptId?: string
  originalDraft: string
  replacement: string
}>

export function preview(id: string, target: EditTarget,
  input: { origin: 'manual' | 'assembled'; context: ContextSnapshot; text: string }
       | { origin: 'model'; candidate: Candidate }): Proposal {
  const data = input.origin === 'model' ? input.candidate : input
  return {
    id, revision: 1, origin: input.origin,
    ...(input.origin === 'model' ? { attemptId: input.candidate.attemptId } : {}),
    target: target.kind === 'replace' ? { ...target, range: { ...target.range } } : { ...target },
    basis: copyContext(data.context), originalDraft: data.text, replacement: data.text
  }
}

export function revise(proposal: Proposal, replacement: string): Proposal {
  return { ...proposal, revision: proposal.revision + 1, replacement }
}

// Confirmation addresses a stored review. Clients cannot substitute a new body at commit.
export type Confirm = Readonly<{
  operationId: string
  documentId: string
  documentRevision: string
  proposalId: string
  proposalRevision: number
}>

export type ReviewState = Readonly<{
  head: DocumentVersion
  context: ContextSnapshot
  sources: readonly Source[]
  activeAttemptId?: string
}>

export type ConflictCode = 'review-changed' | 'document-changed' | 'target-changed'
  | 'context-changed' | 'source-changed' | 'invalid-text' | 'operation-reused'

export function checkReview(state: ReviewState, proposal: Proposal,
  command: Confirm): ConflictCode | null {
  const { head, context, sources } = state
  const { basis, target, replacement } = proposal
  if (proposal.id !== command.proposalId || proposal.revision !== command.proposalRevision) {
    return 'review-changed'
  }
  if (command.documentId !== head.documentId || command.documentRevision !== head.revision ||
      basis.documentId !== head.documentId || basis.documentRevision !== head.revision) {
    return 'document-changed'
  }
  if (!targetMatches(head, target)) return 'target-changed'
  if (!sameContext(basis, context) || (proposal.origin === 'model' &&
      (!proposal.attemptId || proposal.attemptId !== state.activeAttemptId))) return 'context-changed'
  if (basis.materials.some(m => sourceStatus(m, sources.find(s =>
    s.sourceId === m.sourceId && s.documentId === m.documentId)) !== 'current')) return 'source-changed'
  if (!replacement.trim() || /[\r\n]/.test(replacement) ||
      (target.kind === 'replace' && target.range.original === replacement)) return 'invalid-text'
  return null
}
