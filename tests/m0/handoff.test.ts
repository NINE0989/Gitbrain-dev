import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preview, revise, targetFor } from '@gitbrain/core/v1'
import { approvedInput, prepare, candidateFor } from '@gitbrain/runtime'
import { controlledModel, prdCase, reviewHarness } from '@gitbrain/fixtures'

test('M0 handoff: selected evidence → approved request → review → receipt and provenance', async () => {
  const f = prdCase()
  const context = { ...f.context, materials: [f.a, f.b] } // B: explicit order
  const task = prepare('try1', context, '合写为一句')
  const input = approvedInput(task, context, f.sources) // D: recheck before sending
  assert.ok(input)
  assert.deepEqual(input, { instruction: '合写为一句', excerpts: ['首期做 Web', '插件验证选区写入'] })
  const { model, pending } = controlledModel()
  const answer = model.generate(input, new AbortController().signal)
  pending[0]!.resolve('先做 Web，插件试验选区写入')
  const candidate = candidateFor(task, task, await answer)
  assert.ok(candidate)

  const { host, review, provenance } = reviewHarness({ ...f, context, activeAttemptId: task.attemptId })
  const p = preview('p1', f.target, { origin: 'model', candidate }) // A: author edits before accepting
  assert.equal(await review.stage(p), 'staged')
  const draft = revise(p, 'Web 优先，插件仅验证选区写入')
  assert.equal(await review.stage({ ...draft, target: targetFor(f.head, 'history') }), 'stale')
  assert.equal(await review.stage(draft), 'staged')
  assert.deepEqual(await host.read(), f.head)

  const result = await host.commit({ ...f.command, proposalRevision: draft.revision }) // C
  assert.equal(result.status, 'committed')
  assert.equal(result.head.blocks[0]?.text, f.head.blocks[0]?.text)
  assert.equal(result.head.blocks[1]?.text, '🌿Web 优先，插件仅验证选区写入。')
  assert.deepEqual(provenance('op1'), draft)
  assert.deepEqual(await host.receipt('op1'), result.receipt)
})

test('T02/T03: reject a stale or foreign packet before any model call', () => {
  const f = prdCase()
  const task = prepare('t', f.context, '问')
  assert.equal(approvedInput(task, { ...f.context, materials: [f.b] }, f.sources), null)
  assert.equal(approvedInput(task, f.context, [{ ...f.web, revision: 'a2' }]), null)
  assert.equal(approvedInput(task, f.context, [{ ...f.web, documentId: 'other' }]), null)
  assert.equal(approvedInput(task, f.context, []), null)
  assert.equal(approvedInput({ ...task, input: { instruction: '问', excerpts: ['额外材料'] } },
    f.context, f.sources), null)
})

test('T04: generating a new attempt also invalidates an already staged model proposal', async () => {
  const f = prdCase()
  const { review, host, observe } = reviewHarness({ ...f, activeAttemptId: 'old' })
  const p = preview('p1', f.target, { origin: 'model',
    candidate: { attemptId: 'old', context: f.context, text: '旧候选' } })
  await review.stage(p)
  observe({ activeAttemptId: 'new' })
  assert.deepEqual(await host.commit(f.command), { status: 'conflict', code: 'context-changed' })
  assert.deepEqual(await host.read(), f.head)
})
