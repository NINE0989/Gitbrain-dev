import { preview, targetFor, type Confirm, type ContextSnapshot, type DocumentVersion,
  type Excerpt, type Source } from '@gitbrain/core/v1'

export { reviewHarness } from './host.ts'
export { controlledModel } from './model.ts'

// Fresh, deterministic objects on every call. Source and material revisions are independent.
export function prdCase() {
  const documentId = 'prd'
  const text = '🌿首期做 Web。'
  const head: DocumentVersion = {
    schemaVersion: 1, documentId, revision: 'v1', parentRevision: null, title: '产品方案',
    blocks: ['history', 'current'].map(id => ({ id, revision: 1, kind: 'paragraph', text }))
  }
  const web: Source = { documentId, sourceId: 'A', revision: 'a1', kind: 'card', text: '首期做 Web' }
  const plugin: Source = { documentId, sourceId: 'B', revision: 'b1', kind: 'answer', text: '插件验证选区写入' }
  const quote = (s: Source): Excerpt => ({
    id: 'quote-' + s.sourceId, revision: 1, documentId,
    sourceId: s.sourceId, sourceRevision: s.revision,
    range: { from: 0, to: Array.from(s.text).length, original: s.text }
  })
  const a = quote(web), b = quote(plugin)
  const context: ContextSnapshot = {
    documentId, documentRevision: head.revision, sessionId: 'one',
    branchId: 'web', contextRevision: 1, materials: [a], decisions: []
  }
  const target = targetFor(head, 'current', { startUTF16: 2, endUTF16: text.length - 1 })
  const proposal = preview('p1', target, {
    origin: 'assembled', context, text: '首期使用 Web 验证审阅'
  })
  const command: Confirm = {
    documentId, documentRevision: head.revision, operationId: 'op1',
    proposalId: proposal.id, proposalRevision: proposal.revision
  }
  return { head, context, target, proposal, command, a, b, web, plugin, sources: [web, plugin] }
}
