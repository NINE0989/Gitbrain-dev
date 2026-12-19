import { test } from 'node:test'
import assert from 'node:assert/strict'
import { candidateFor, prepare } from '@gitbrain/runtime'
import { controlledModel, prdCase } from '@gitbrain/fixtures'

test('T04: a provider can finish after abort without replacing the active result', async () => {
  const { context } = prdCase()
  const { model, pending } = controlledModel()
  const first = prepare('1', context, '解释')
  const second = prepare('2', { ...context, branchId: 'b', contextRevision: 2 }, '比较')
  const stop = new AbortController()
  const old = model.generate(first.input, stop.signal)
  stop.abort()
  const active = model.generate(second.input, new AbortController().signal)
  pending[1]!.resolve('采用第二个方向')
  assert.equal(candidateFor(second, second, await active)?.text, '采用第二个方向')
  pending[0]!.resolve('过期结果')
  assert.equal(candidateFor(first, second, await old), null)
  assert.equal(candidateFor(first, null, '取消后返回'), null)
})

test('T04: changing branch, session, instruction, decision or attempt invalidates a result', () => {
  const { context } = prdCase()
  const job = prepare('1', context, '解释')
  for (const delta of [{ sessionId: 'two' }, { branchId: 'b' }, { contextRevision: 2 },
    { documentRevision: 'v2' }, { decisions: [{ id: 'scope', revision: 2 }] }]) {
    assert.equal(candidateFor(job, prepare('1', { ...context, ...delta }, '解释'), '旧'), null)
  }
  assert.equal(candidateFor(job, prepare('1', context, '换一种说法'), '旧'), null)
  assert.equal(candidateFor(job, prepare('2', context, '解释'), '旧'), null)
})
