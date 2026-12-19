import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Conflict, propose, resolveChange, select } from '@gitbrain/core'

const base = { id: 'a', revision: '1', text: '🌿方案\n方案' }
const selected = select(base, 5, 7)
const patch = propose(selected, '文稿')

test('only replaces the second occurrence, even after a non-BMP character', () => {
  assert.deepEqual([selected.from, selected.to], [4, 6])
  assert.equal(resolveChange(base, patch).text, '🌿方案\n文稿')
  assert.equal(base.text, '🌿方案\n方案')
})

test('no fuzzy fallback after a revision, document switch or manual edit', () => {
  for (const change of [{ revision: '2' }, { id: 'b' }, { text: '🌿方案' }]) {
    assert.throws(() => resolveChange({ ...base, ...change }, patch), Conflict)
  }
  assert.throws(() => resolveChange(base, { ...patch, target: { ...selected, original: '内容' } }), Conflict)
})

test('rejects empty ranges, invalid offsets and partial graphemes', () => {
  for (const offset of [1, -1, 0.5, NaN, 8, 7]) {
    assert.throws(() => select(base, offset, 7), RangeError)
  }
  for (const text of ['á', '👩‍💻', '\r\n']) {
    assert.throws(() => select({ ...base, text }, 0, 1), RangeError)
  }
  assert.throws(() => propose(selected, selected.original))
})

test('proposal retains the selected source at review time', () => {
  const material = { id: 'b', label: '备选', text: 'Web' }
  const proposal = propose(selected, 'Web', [material])
  material.text = '其他'
  assert.equal(proposal.sources[0]?.text, 'Web')
})
