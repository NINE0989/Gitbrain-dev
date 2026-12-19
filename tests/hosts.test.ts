import 'fake-indexeddb/auto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Conflict, propose, select } from '@gitbrain/core'
import { editorDocument } from '../apps/obsidian/src/editor.ts'
import { localDocument } from '../apps/web/src/store.ts'

const seed = '🌿原稿 原稿'
function buffer() {
  let text = seed
  let path = 'doc.md'
  const host = editorDocument({
    getValue: () => text,
    offsetToPos: ch => ({ line: 0, ch }),
    replaceRange: (value, start, end) => {
      text = text.slice(0, start.ch) + value + text.slice(end?.ch)
    }
  }, () => path)
  return { host, switchFile() { path = 'other.md' }, edit() { text += '!' } }
}

test('Web and simulated Obsidian accept the same edit and reject a replay', async () => {
  const web = localDocument(seed, 'parity')
  const { host } = buffer()
  for (const [adapter, snapshot] of [[web, (await web.history())[0]!], [host, host.read()]] as const) {
    const proposal = propose(select(snapshot, 5, 7), '新稿')
    assert.equal((await adapter.commit(proposal)).text, '🌿原稿 新稿')
    await assert.rejects(adapter.commit(proposal), Conflict)
  }
  await web.close()
})

test('different file or edited buffer invalidates the open preview', async () => {
  for (const action of ['switchFile', 'edit'] as const) {
    const mock = buffer()
    const preview = propose(select(mock.host.read(), 5, 7), '新稿')
    mock[action]()
    await assert.rejects(mock.host.commit(preview), Conflict)
    assert.ok(mock.host.read().text.startsWith(seed))
  }
})

test('concurrent tabs append exactly one revision and preserve the initial snapshot', async () => {
  const a = localDocument(seed, 'race')
  const b = localDocument(seed, 'race')
  const [[va], [vb]] = await Promise.all([a.history(), b.history()])
  const results = await Promise.allSettled([
    a.commit(propose(select(va!, 2, 4), '甲')),
    b.commit(propose(select(vb!, 2, 4), '乙'))
  ])
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.ok(results.some(r => r.status === 'rejected' && r.reason instanceof Conflict))
  const versions = await b.history()
  assert.equal(versions.length, 2)
  assert.equal(versions[1]?.text, seed)
  await Promise.all([a.close(), b.close()])
})
