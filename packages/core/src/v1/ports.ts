import type { DocumentVersion, Draft } from './document.ts'
import type { ContextSnapshot } from './exploration.ts'
import type { Confirm, ConflictCode, Proposal } from './review.ts'

export type Receipt = Readonly<{
  confirmation: Confirm
  committedRevision: string
}>

export type CommitResult =
  | Readonly<{ status: 'committed' | 'replayed'; receipt: Receipt; head: DocumentVersion }>
  | Readonly<{ status: 'conflict'; code: ConflictCode }>
  | Readonly<{ status: 'unknown'; operationId: string }>

// Bind to one author and document. read() returns the current confirmed snapshot.
// Hosts without reliable writes only implement Reader, never a fake successful commit.
export interface Reader {
  read(): Promise<DocumentVersion>
}

export interface DocumentHost extends Reader {
  commit(command: Confirm): Promise<CommitResult>
  receipt(operationId: string): Promise<Receipt | null>
}

export interface DraftStore {
  load(documentId: string, sessionId: string): Promise<Draft | null>
  save(draft: Draft): Promise<'saved' | 'stale'>
}

// UI owns focus and editable state. A second proposal revision always requires preview.
export interface ReviewPort {
  stage(proposal: Proposal): Promise<'staged' | 'stale'>
  discard(proposalId: string, revision: number): Promise<'discarded' | 'stale'>
}

export type Selection = Readonly<{
  sourceId: string
  excerptId?: string
}>

export interface ExplorationPort {
  resolve(selection: readonly Selection[], mode: 'selected' | 'ancestors' | 'blank'): ContextSnapshot
}
