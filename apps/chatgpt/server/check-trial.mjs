import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

// Use only the disposable test deployment. Never print the endpoint or board key.
const endpoint = new URL(process.env.GITBRAIN_TRIAL_URL)
assert.equal(endpoint.protocol,'https:')
assert.match(endpoint.pathname,/^\/[a-f0-9]{48}\/mcp$/)
const client = new Client({name:'gitbrain-trial',version:'1'})
async function call(name,args) {
  const result = await client.callTool({name, arguments:args})
  if (result.isError) throw Error(name)
  console.log('OK',name)
  return result._meta?.board
}
try {
  await client.connect(new StreamableHTTPClientTransport(endpoint))
  const tools = (await client.listTools()).tools
  const uri = tools.find(t => t.name === 'open_workspace')._meta.ui.resourceUri
  const resource = await client.readResource({uri})
  assert.ok(resource.contents[0].text.includes('划词追问'))
  console.log('OK widget')
  const question = '解 x² = x，条件 x > 0'
  const {workspace,key} = await call('open_workspace',{title:'隧道自测',question,answer:'x = 1'})
  const access = {workspace,key}
  const target = {workspace,node:'question',revision:0}
  for (const accept of [false,true]) {
    const board = await call('begin_branch',{...target,key,start:question.indexOf('x >'),quote:'x > 0',prompt:'改成 x ≥ 0 呢'})
    const request = board.branches.at(-1).request
    await call('stage_proposal',{...target,request,reply:'0 和 1',replacement:'x ≥ 0'})
    const review = await call('get_workspace',access)
    assert.equal(review.question,question)
    assert.equal(review.branches.at(-1).reply,'0 和 1')
    await call('decide_proposal',{...target,key,request,accept})
    const saved = await call('get_workspace',access)
    assert.equal(saved.question, accept ? question.replace('>','≥') : question)
    assert.equal(saved.revision,Number(accept))
  }
  console.log('PASS remote MCP fixture')
} catch (error) {
  console.error('FAIL',error.name,error.code ?? '')
  process.exitCode = 1
} finally {
  await client.close()
}
