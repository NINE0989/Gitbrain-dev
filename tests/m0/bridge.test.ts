import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pack, selection, unpack, transfer } from '../../packages/bridge/src/index.ts'

test('capture strips private fields, credentials, query and hash; never executes writes', async () => {
  const data = { version: 1 as const, text: '  选中文本 ', title: 'example',
    url: 'https://example.org/page?token=test#x', command: 'commit' }
  const value = unpack(pack(data))
  assert.deepEqual(value, { version: 1, text:'选中文本', title:'example', url:'https://example.org/page' })
  for (const url of ['javascript:alert(1)', 'https://user:pwd@example.org', 'file:///notes'])
    assert.throws(() => selection({...data,url}))
  assert.throws(() => unpack(JSON.stringify(data)))
  assert.throws(() => selection({...data,text:' '.repeat(100)}))
  let count = 0
  const target = {workspaceId:'test', snapshot:()=>[], async importSelection(input:unknown) {
    assert.deepEqual(input,value)
    count++
    return 'cancelled' as const
  }}
  assert.equal(await transfer({capture:async()=>null},target),'cancelled')
  assert.equal(await transfer({capture:async()=>data},target),'cancelled')
  assert.equal(count,1)
})
