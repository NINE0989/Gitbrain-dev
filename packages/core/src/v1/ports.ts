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

// Optional host capabilities. Keep the contract usable without DOM or browser types.
export type Cancellation = {
  readonly aborted: boolean
  throwIfAborted(): void
}
export type Vector = Float32Array
export interface EmbeddingPort {
  readonly modelId: string
  readonly dimensions: number
  embed(texts: readonly string[], options: {
    purpose: 'query' | 'document'
    signal?: Cancellation
  }): Promise<readonly Vector[]>
}

export type Fragment = Readonly<{ id: string; node: string; label: string; text: string }>
export type Hit = Fragment & { score: number; via: 'keyword' | 'semantic' | 'both' }
export interface RetrievalPort {
  // The caller supplies an allowed, live snapshot on every request.
  retrieve(query: string, fragments: readonly Fragment[], options?: {
    limit?: number; signal?: Cancellation
  }): Promise<Hit[]>
}

export type Citation = Readonly<{ title: string; url: string; excerpt?: string }>
export type WebAction = 'search' | 'read'
export interface SearchPort {
  // Managed search and URL reading share the provider's generation request.
  available(model: string): readonly WebAction[]
  citations(content: string, annotations: unknown): Citation[]
}

export type Capture = Readonly<{ version: 1; text: string; title: string; url?: string }>
export interface CapturePort {
  capture(): Promise<Capture | null>
}

export interface WorkspaceBridge {
  readonly workspaceId: string
  snapshot(): readonly Fragment[]
  // Host must obtain confirmation before importing a selection.
  importSelection(selection: Capture): Promise<'imported' | 'cancelled'>
}
