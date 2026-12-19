import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceStatus, sameContext, revise } from '@gitbrain/core/v1'
import { prepare } from '@gitbrain/runtime'
import { prdCase, reviewHarness } from '@gitbrain/fixtures'

test('T02: explicit ordered excerpts only, with no automatic ancestors or draft text', () => {
  const { context, a, b } = prdCase()
  const task = prepare('1', { ...context, materials: [b, a] }, '比较')
  assert.deepEqual(task.input, { instruction: '比较', excerpts: ['插件验证选区写入', '首期做 Web'] })
  assert.deepEqual(prepare('2', { ...context, materials: [] }, '空白').input.excerpts, [])
  assert.equal(sameContext(task.context, { ...context, materials: [a, b] }), false)
})

test('T03: keep a1 as the quotation revision when the card becomes a2', async () => {
  const f = prdCase()
  const { review, host, observe } = reviewHarness(f)
  const updated = { ...f.web, revision: 'a2', text: '改做插件' }
  assert.equal(sourceStatus(f.a, f.web), 'current')
  assert.equal(sourceStatus(f.a, updated), 'changed')
  assert.equal(sourceStatus(f.a), 'missing')
  assert.equal(f.a.sourceRevision, 'a1')
  assert.equal(f.a.range.original, '首期做 Web')
  await review.stage(f.proposal)
  observe({ sources: [updated, f.plugin] })
  assert.deepEqual(await host.commit(f.command), { status: 'conflict', code: 'source-changed' })
  assert.deepEqual(await host.read(), f.head)
})

test('T03: replacing A with B or reselecting A does not reattribute a draft', async () => {
  const f = prdCase()
  const { review, host, observe } = reviewHarness(f)
  await review.stage(f.proposal)
  for (const material of [f.b, { ...f.a, revision: 2 }]) {
    observe({ context: { ...f.context, materials: [material] } })
    assert.deepEqual(await host.commit(f.command), { status: 'conflict', code: 'context-changed' })
  }
  assert.equal(await host.receipt('op1'), null)
  assert.deepEqual(await host.read(), f.head)
})

test('T06: new wording requires a new confirmation, retries reuse a receipt', async () => {
  const f = prdCase()
  const { review, host, provenance } = reviewHarness(f)
  await review.stage(f.proposal)
  const edited = revise(f.proposal, 'Web 优先')
  assert.equal(await review.stage(edited), 'staged')
  assert.deepEqual(await host.commit(f.command), { status: 'conflict', code: 'review-changed' })
  const cmd = { ...f.command, proposalRevision: edited.revision }
  const results = await Promise.all([host.commit(cmd), host.commit(cmd)])
  assert.deepEqual(results.map(r => r.status), ['committed', 'replayed'])
  assert.equal((await host.receipt('op1'))?.committedRevision, (await host.read()).revision)
  assert.equal(provenance('op1')?.basis.materials[0]?.sourceRevision, 'a1')
  assert.equal(provenance('op1')?.originalDraft, f.proposal.replacement)
  assert.deepEqual(await host.commit(f.command), { status: 'conflict', code: 'operation-reused' })
})
