import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

test('本地 STDIO 可读取组件，两个进程共享文稿时拒绝过期写入', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gitbrain-stdio-'))
  const clients = []
  t.after(async () => {
    await Promise.all(clients.map(c => c.close()))
    rmSync(dir, { recursive:true, maxRetries:3 })
  })
  async function connect() {
    const client = new Client({name:'local-test', version:'1'})
    clients.push(client)
    await client.connect(new StdioClientTransport({
      command:process.execPath, args:[join(import.meta.dirname,'stdio.mjs')],
      cwd:dir, env:{GITBRAIN_DATA_DIR:dir}
    }))
    return client
  }
  const first = await connect()
  const {tools} = await first.listTools()
  const uri = tools.find(tool => tool.name === 'open_workspace')._meta.ui.resourceUri
  assert.ok(uri.endsWith('/workspace-v23-absorb.html'))
  const {resources} = await first.listResources()
  assert.equal(resources.find(r => r.uri === uri).mimeType,'text/html;profile=mcp-app')
  const widget = await first.readResource({uri})
  assert.equal(widget.contents[0].mimeType,'text/html;profile=mcp-app')
  assert.ok(widget.contents[0].text.includes('划词追问'))
  assert.ok(widget.contents[0].text.includes('Markdown 源码'))
  assert.ok(widget.contents[0].text.includes('data:font/woff2'))
  const home=await first.callTool({name:'open_home',arguments:{}})
  assert.deepEqual(home.structuredContent,{view:'home'})
  assert.ok(!JSON.stringify(home.content).includes(home._meta.home.token))
  const resumed=await first.callTool({name:'get_home',arguments:home._meta.home})
  assert.deepEqual(resumed._meta.home.recent,[])
  const opened = await first.callTool({name:'open_workspace',arguments:{
    title:'示例',question:'x² = x，x > 0',answer:'1'
  }})
  const {workspace,key} = opened._meta.board
  assert.deepEqual(opened.structuredContent,{title:'示例',revision:0})
  assert.ok(!JSON.stringify(opened.content).includes(key))
  const second = await connect()
  const results = await Promise.all([first,second].map((client,i) =>
    client.callTool({name:'save_document',arguments:{
      workspace,key,node:'answer',revision:0,body:'解答 ' + i
    }})
  ))
  assert.equal(results.filter(r => r.isError).length,1)
  const read = await second.callTool({name:'get_workspace',arguments:{workspace,key}})
  assert.equal(read._meta.board.revision,1)
  assert.equal(read._meta.board.answer,results.find(r=>!r.isError)._meta.board.answer)
})
