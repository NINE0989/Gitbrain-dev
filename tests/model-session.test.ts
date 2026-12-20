import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
const path='../apps/web/model-session.mjs'
const {modelSessions}=await import(path)

test('model credentials stay in the local session and only a valid provider probe replaces them',async()=>{
  const sent:{endpoint:string;authorization:string;body:string}[]=[]
  const sessions=modelSessions(async (endpoint:string,options:RequestInit)=>{
    sent.push({endpoint,authorization:new Headers(options.headers).get('authorization')!,body:String(options.body)})
    if (String(options.body).includes('invalid')) return new Response('private',{status:401})
    return Response.json({choices:[{message:{content:'OK'}}]})
  })
  const defaults={endpoint:'https://local.example/chat/completions',key:'original-secret',model:'default'}
  let cookie=''
  function req(body?:object,port=4173) {
    return Object.assign(Readable.from(body?[JSON.stringify(body)]:[]),{
      headers:{cookie},socket:{localPort:port},method:body?'POST':'GET'
    })
  }
  async function call(status:number,body?:object) {
    let result
    await sessions.configure(req(body),{setHeader(name:string,value:string){
      assert.equal(name,'Set-Cookie')
      assert.match(value,/HttpOnly; SameSite=Strict; Path=\/api/)
      cookie=value.split(';')[0]!
    }},(code:number,value:unknown)=>{
      assert.equal(code,status)
      assert.doesNotMatch(JSON.stringify(value)+cookie,/secret|private/)
      result=value
    },defaults,new AbortController().signal)
    assert.ok(result)
  }
  const settings={action:'apply',model:'test-model',provider:'deepseek',key:'new-secret'}
  await call(200)
  await call(400,{...settings,provider:'https://other.example'})
  await call(400,{...settings,key:''})
  assert.equal(sent.length,0)
  await call(200,settings)
  assert.equal(sent[0]!.endpoint,'https://api.deepseek.com/chat/completions')
  assert.equal(sent[0]!.authorization,'Bearer new-secret')
  assert.deepEqual(JSON.parse(sent[0]!.body).messages,[{role:'user',content:'Reply only OK.'}])
  await call(200)
  assert.equal(sessions.active(req(),defaults).key,'new-secret')
  assert.equal(sessions.active(req(undefined,4189),defaults).key,'original-secret')
  await call(400,{...settings,key:'',provider:'qwen'})
  assert.equal(sent.length,1)
  await call(502,{...settings,model:'invalid',key:'bad-secret'})
  assert.equal(sessions.active(req(),defaults).key,'new-secret')
  await call(200,{...settings,key:'',model:'other-model'})
  assert.equal(sessions.active(req(),defaults).model,'other-model')
  const previous=req()
  await call(200,{action:'reset'})
  assert.equal(sessions.active(req(),defaults).key,'original-secret')
  assert.equal(sessions.active(previous,defaults),null)
})
