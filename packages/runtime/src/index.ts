import { copyContext, sameContext, sourceStatus, type Candidate,
  type ContextSnapshot, type Source } from '@gitbrain/core/v1'

export * from './relevance.ts'
export * from './generation.ts'

// Only user-approved text crosses the model boundary. The host retains all identifiers.
export type ModelInput = Readonly<{
  instruction: string
  excerpts: readonly string[]
}>

export interface ModelPort {
  generate(input: ModelInput, signal: AbortSignal): Promise<string>
}

export type Task = Readonly<{
  attemptId: string
  context: ContextSnapshot
  input: ModelInput
}>

export function prepare(attemptId: string, context: ContextSnapshot, instruction: string): Task {
  const frozen = copyContext(context)
  return { attemptId, context: frozen, input: {
    instruction, excerpts: frozen.materials.map(m => m.range.original)
  } }
}

// Rebuild the wire payload from the selected snapshots, never forward the task object.
// Invoke only on explicit confirmation, with the latest local state.
export function approvedInput(task: Task, current: ContextSnapshot,
  sources: readonly Source[]): ModelInput | null {
  if (!sameContext(task.context, current)) return null
  const excerpts: string[] = []
  for (const m of current.materials) {
    const source = sources.find(s => s.sourceId === m.sourceId && s.documentId === m.documentId)
    if (sourceStatus(m, source) !== 'current') return null
    excerpts.push(m.range.original)
  }
  if (excerpts.length !== task.input.excerpts.length ||
      excerpts.some((text, i) => text !== task.input.excerpts[i])) return null
  return { instruction: task.input.instruction, excerpts }
}

// Called after a response arrives, even if the provider ignored cancellation.
export function candidateFor(task: Task, active: Task | null, text: string): Candidate | null {
  if (!active || !text.trim() || task.attemptId !== active.attemptId ||
      !sameContext(task.context, active.context) || task.input.instruction !== active.input.instruction) {
    return null
  }
  return { attemptId: task.attemptId, context: copyContext(task.context), text }
}
export * from './harness.ts'
export * from './topics.ts'
export * from './knowledge.ts'
export * from './branch.ts'
export * from './convergence.ts'
export * from './integration.ts'
export * from './formulas.ts'
