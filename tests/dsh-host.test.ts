import {test} from 'node:test'
import assert from 'node:assert/strict'
import {answerBody,answerMarkdown} from '../apps/web/src/adapters/answer.ts'
const entry='../apps/dsh/host.mjs'
const {generate}=await import(entry)
const defaults={action:'start',instruction:'如何安排末班车？',text:'',context:[],turns:[]}
const workspace=crypto.randomUUID()
const headers={'x-gitbrain-workspace':workspace,'content-type':'application/json','x-gitbrain':'panel'}
function request(input:object=defaults,init:RequestInit={}){
  return new Request('http://localhost/api/gitbrain/assist',{method:'POST',headers,body:JSON.stringify(input),...init})
}
const route={model:'test-model',provider:'profile'}
const host=(stream:Function)=>({workspaceRegistry:{get:(id:string)=>id===workspace},agentDefaultModel:{currentSelection:()=>route},llm:{stream}})
const delta=(text:string)=>({type:'text-delta',text})
const finish={type:'finish',reason:{kind:'stop'}}

test('complete answers keep formatting, literal HTML and TeX without activating unsafe links',()=>{
  assert.equal(answerMarkdown('**夜班车**\n\n原文','夜班车'),'原文')
  assert.equal(answerMarkdown('# 夜班车\n\n原文','其他话题'),'# 夜班车\n\n原文')
  assert.equal(answerMarkdown('**夜班车**','夜班车'),'**夜班车**')
  const answer=answerBody('**司机**\n\n1. 停车\n2. 离站\n\n<b>文本</b> 与 $x_1$')
  assert.equal(answer.content?.[0]?.content?.[0]?.marks?.[0]?.type,'bold')
  assert.equal(answer.content?.[1]?.type,'orderedList')
  assert.equal(answer.content?.[2]?.content?.[0]?.text,'<b>文本</b> 与 $x_1$')
  assert.equal(answerBody('| 方案 | 结果 |\n| --- | --- |\n| 一 | 通过 |').content?.[0]?.type,'table')
  assert.throws(()=>answerBody('[失效链接](javascript:alert(1))'))
  assert.throws(()=>answerBody('[本地文件](file:///private)'))
})

test('dsh refuses invalid panel requests before consulting the model',async()=>{
  let calls=0
  const stub=host(()=>{calls++})
  for (const [req,status] of [
    [request(defaults,{headers:{}}),403],[request({action:'shell'}),400],
    [request(defaults,{headers:{...headers,'x-gitbrain-workspace':crypto.randomUUID()}}),403],
    [request({...defaults,attachments:[{kind:'text'}]}),400],
    [request({...defaults,instruction:'a'.repeat(36000)}),413],
    [request(defaults,{body:'bad'}),400],[request(defaults,{body:' '.repeat(1048577)}),413]
  ] as const) assert.equal((await generate(stub,req)).status,status)
  assert.equal(calls,0)
})

test('dsh sends only prepared text, with correct role order and no extra tools',async()=>{
  let args:any
  const stub=host(async function*(input:unknown){
    args=input
    yield {type:'reasoning-delta',text:'private'}
    yield delta('答');yield delta('案');yield finish
  })
  const response=await generate(stub,request({...defaults,action:'selection',text:'末班车',
    turns:[{question:'谁用？',answer:'师生'}],apiKey:'not-forwarded',tools:['unsafe']}))
  assert.deepEqual(await response.json(),{answer:'答案'})
  assert.equal(args.model,route.model)
  assert.equal(args.provider,route.provider)
  assert.deepEqual(args.messages.map((m:{role:string})=>m.role),['user','assistant','user'])
  assert.match(args.messages[0].content[0].text,/末班车/)
  assert.doesNotMatch(JSON.stringify(args),/not-forwarded|unsafe|private/)
})

test('dsh distinguishes completion from truncation, empty answer and provider failure',async()=>{
  for(const [mode,complete] of [['stop',true],['length',false],['failure',false],['empty',false]] as const){
    const stub=host(async function*(){
      if(mode!=='empty')yield delta('片段')
      if(mode==='failure')throw Error('sensitive backend details')
      yield {type:'finish',reason:{kind:mode==='length'?'length':'stop'}}
    })
    const stream=await generate(stub,request())
    const raw=await stream.text()
    assert.doesNotMatch(raw,/sensitive/)
    assert.equal(raw.includes('"done":true'),complete)
    assert.equal(raw.includes('"error"'),!complete)
    const response=await generate(stub,request({...defaults,action:'selection',text:'文字'}))
    assert.equal(response.status,complete?200:502)
  }
})

test('cancelling a panel stream aborts the dsh model request',async()=>{
  let signal!:AbortSignal
  const stream=await generate(host(async function*(input:{signal:AbortSignal}){
    signal=input.signal
    yield delta('未完')
    if(!signal.aborted)await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
  }),request())
  const reader=stream.body.getReader()
  await reader.read()
  await reader.cancel()
  assert.equal(signal.aborted,true)
})

test('dsh relation requests contain only the chosen excerpts and require web mode off',async()=>{
  const excerpts=['乘客按下按钮','司机收到停车通知']
  let sent:string[]=[]
  const stub=host(async function*(args:any){
    sent.push(args.messages[0].content[0].text)
    yield delta('判断'); yield finish
  })
  const input={action:'relate',webMode:'off',excerpts}
  for(const extra of [{webMode:'on'},{context:[]},{excerpts:[excerpts[0]]},{excerpts:['x'.repeat(501),'b']}]){
    assert.equal((await generate(stub,request({...input,...extra}))).status,400)
  }
  assert.deepEqual(await (await generate(stub,request(input))).json(),{answer:'判断'})
  assert.deepEqual(sent,[JSON.stringify(excerpts)])
})
