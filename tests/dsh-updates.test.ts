import test from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error The host is a standalone JS module.
import {isUpgrade,updateHandler} from '../apps/dsh/updates.mjs'

const req=new Request('https://local/updates',{headers:{'x-gitbrain':'panel'}})
const entry={name:'dsh-gitbrain',version:'0.3.10',sha256:'a'.repeat(64)}
test('only newer numeric releases notify',()=>{
  for(const v of ['0.3.10','0.4.0','1.0.0'])assert.equal(isUpgrade('0.3.3',v),true)
  for(const v of ['0.3.3','0.2.99','0.3.4-beta','0.3.04',null,'x'])assert.equal(isUpgrade('0.3.3',v),false)
})
test('anonymous check shares a single in-flight request and ignores remote links',async()=>{
  let calls=0
  const check=updateHandler('0.3.3',async (url:string,options:RequestInit)=>{
    calls++
    assert.equal(url,'https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/dsh-dist/latest.json')
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'error')
    assert.equal(options.body,undefined)
    return Response.json({...entry,url:'https://invalid/'})
  })
  assert.equal((await check(new Request('https://local/updates'))).status,403)
  assert.equal(calls,0)
  for(const r of await Promise.all([check(req),check(req)]))
    assert.deepEqual(await r.json(),{current:'0.3.3',latest:'0.3.10',available:true})
  assert.equal(calls,1)
})
test('no spurious update or success for failed checks',async()=>{
  for(const value of [{...entry,name:'other'},{...entry,version:'v1'},{...entry,sha256:'bad'},'x'.repeat(4097),null]){
    const check=updateHandler('0.3.3',async()=>{if(!value)throw Error('timeout');return Response.json(value)})
    assert.deepEqual(await (await check(req)).json(),{current:'0.3.3',error:'offline'})
  }
})
