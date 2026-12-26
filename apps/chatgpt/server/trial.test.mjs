import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { listen } from './index.mjs'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

test('临时服务仅允许随机路径，拒绝访问演示页面与磁盘数据库', async t => {
  const path = '/' + randomBytes(24).toString('hex') + '/mcp'
  assert.throws(() => listen(0, undefined, path))
  assert.throws(() => listen(0, ':memory:', '/mcp'))
  const http = listen(0, ':memory:', path)
  await once(http,'listening')
  const url = 'http://127.0.0.1:' + http.address().port
  const client = new Client({ name:'trial', version:'1' })
  t.after(async () => { await client.close(); http.close() })
  for (const route of ['/', '/demo.html', '/data/local.sqlite', '/mcp', path + '/']) {
    assert.equal((await fetch(url + route)).status,404)
    assert.equal((await fetch(url + route,{method:'POST'})).status,404)
  }
  assert.equal((await fetch(url + path, { headers:{ Origin:'https://example.com' } })).status,403)
  await client.connect(new StreamableHTTPClientTransport(new URL(url + path)))
  const {tools}=await client.listTools()
  assert.equal(tools.length,17)
  assert.deepEqual(tools.find(t=>t.name==='notebook')._meta.ui.visibility,['app'])
  assert.deepEqual(tools.find(t=>t.name==='record_decision')._meta.ui.visibility,['app'])
  const result = await client.callTool({ name:'open_workspace',
    arguments:{ title:'例题', question:'x² = x，x > 0', answer:'x = 1' } })
  assert.equal(result._meta.board.answer,'x = 1')
  assert.ok(!JSON.stringify(result.content).includes(result._meta.board.key))
})
