import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preview, targetFor, targetMatches } from '@gitbrain/core/v1'
import { prdCase, reviewHarness } from '@gitbrain/fixtures'

test('T01: preserve the first duplicate and emoji when replacing the second block', async () => {
  const f = prdCase()
  const { host, review } = reviewHarness(f)
  assert.equal(f.target.kind === 'replace' && f.target.range.from, 1)
  assert.equal(await review.stage(f.proposal), 'staged')
  assert.deepEqual(await host.read(), f.head)
  assert.equal((await host.commit(f.command)).status, 'committed')
  const next = await host.read()
  assert.deepEqual(next.blocks.map(b => b.text), ['🌿首期做 Web。', '🌿首期使用 Web 验证审阅。'])
  assert.equal(next.parentRevision, f.head.revision)
})

test('T01: deleted target cannot fall back to the remaining identical sentence', async () => {
  const f = prdCase()
  const changed = { ...f.head, blocks: f.head.blocks.slice(0, 1) }
  const { host, review } = reviewHarness({ ...f, head: changed })
  await review.stage(f.proposal)
  assert.deepEqual(await host.commit(f.command), { status: 'conflict', code: 'target-changed' })
  assert.deepEqual(await host.read(), changed)
  assert.equal(targetMatches({ ...f.head, revision: 'v2' }, f.target), false)
  assert.throws(() => targetFor(f.head, 'current', { startUTF16: 1, endUTF16: 3 }), RangeError)
})

test('P04: append after the requested block or reject without writing', async () => {
  const f = prdCase()
  const { host, review } = reviewHarness(f)
  const p = preview('p1', targetFor(f.head, 'history'),
    { origin: 'manual', text: '插件是备选。', context: { ...f.context, materials: [] } })
  assert.equal(await review.stage(p), 'stale')
  assert.equal(await review.stage(f.proposal), 'staged')
  assert.equal(await review.discard('p1', 1), 'discarded')
  assert.equal(await review.stage(f.proposal), 'stale')
  assert.equal((await host.commit(f.command)).status, 'conflict')
  assert.deepEqual(await host.read(), f.head)
  const manual = reviewHarness({ ...f, context: p.basis })
  await manual.review.stage(p)
  assert.equal((await manual.host.commit(f.command)).status, 'committed')
  assert.deepEqual((await manual.host.read()).blocks.map(b => b.text),
    ['🌿首期做 Web。', '插件是备选。', '🌿首期做 Web。'])
})
