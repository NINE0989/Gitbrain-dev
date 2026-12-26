import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
  const stage=tools.find(t=>t.name==='stage_proposal')._meta
  assert.deepEqual(stage.ui.visibility,['model'])
  assert.equal(stage.ui.resourceUri,tools.find(t=>t.name==='open_workspace')._meta.ui.resourceUri)
  assert.equal(stage['openai/outputTemplate'],stage.ui.resourceUri)
  assert.deepEqual(tools.find(t=>t.name==='notebook')._meta.ui.visibility,['app'])
  assert.deepEqual(tools.find(t=>t.name==='record_decision')._meta.ui.visibility,['app'])
  const result = await client.callTool({ name:'open_workspace',
    arguments:{ title:'例题', question:'x² = x，x > 0', answer:'x = 1' } })
  assert.equal(result._meta.board.answer,'x = 1')
  assert.ok(!JSON.stringify(result.content).includes(result._meta.board.key))
})

for (const trial of [false,true]) test((trial?'隔离':'普通 HTTP')+' 重连、回复卡片、拒绝重放与两轮回写', async t => {
  const path = trial ? '/' + randomBytes(24).toString('hex') + '/mcp' : '/mcp'
  const dir = trial ? null : mkdtempSync(join(tmpdir(),'gitbrain-http-'))
  let http, url
  async function start(){
    http = trial ? listen(0, ':memory:', path) : listen(0, join(dir,'test.sqlite'))
    await once(http,'listening')
    url = new URL('http://127.0.0.1:' + http.address().port + path)
  }
  async function stop(){
    if (http?.listening) await new Promise(resolve=>http.close(resolve))
  }
  t.after(async()=>{
    await stop()
    if(dir) rmSync(dir,{recursive:true,force:true})
  })
  await start()
  // The web host may use different transports for interactive and model tools.
  async function call(name,args,expectError=false) {
    const client = new Client({name:'reconnect',version:'1'})
    try {
      await client.connect(new StreamableHTTPClientTransport(url))
      const result=await client.callTool({name,arguments:args})
      if(expectError){
        assert.equal(result.isError,true)
        assert.equal(result._meta,undefined)
        assert.equal(result.structuredContent,undefined)
        return
      }
      assert.ok(!result.isError,name)
      if(name==='stage_proposal'){
        assert.equal(result._meta.inlineReply,true)
        assert.ok(!JSON.stringify([result.content,result.structuredContent]).includes(result._meta.board.key))
      }
      return result._meta?.board
    } finally { await client.close() }
  }
  const question='解 x² = x，条件 x > 0'
  const answer='只取 1'
  const {workspace,key}=await call('open_workspace',{title:'重连',question,answer})
  const access={workspace,key}
  const target={workspace,node:'question',revision:0}
  for(const accept of [false,true]){
    const waiting=await call('begin_branch',{...target,key,start:question.indexOf('x >'),quote:'x > 0',prompt:'改成 x ≥ 0 呢'})
    const request=waiting.branches.at(-1).request
    const proposal={...target,request,reply:'非负包含零',replacement:'x ≥ 0',linkedAnswer:'0 和 1'}
    await call('stage_proposal',{...proposal,revision:1},true)
    const resumed=await call('stage_proposal',proposal)
    await call('stage_proposal',proposal,true)
    const board=await call('get_workspace',access)
    assert.deepEqual(resumed,board)
    assert.equal(board.branches.at(-1).status,'review')
    assert.equal(board.question,question)
    const decided=await call('decide_proposal',{...target,key,request,accept})
    assert.equal(decided.answer,answer)
    if(!accept)assert.equal(decided.revision,0)
    else await call('decide_proposal',{...access,node:'answer',revision:1,request:decided.branches.at(-1).request,accept:true})
  }
  if(!trial){
    await stop()
    await start()
  }
  const reopened=await call('get_workspace',access)
  assert.equal(reopened.question,question.replace('>','≥'))
  assert.equal(reopened.answer,'0 和 1')
  assert.equal(reopened.revision,2)
  assert.equal(Object.keys(reopened.cards).length,2)
})
