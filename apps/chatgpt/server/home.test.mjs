import test from 'node:test'
import assert from 'node:assert/strict'
import {createStore} from './workspace.mjs'

test('首页只打开本卡片的文稿；起稿回传不可重复、不可在取消后写入',t=>{
  const store=createStore(':memory:','local','test')
  t.after(()=>store.close())
  const {run}=store
  const a=run('open_home',{}),b=run('open_home',{})
  const act=(action,extra={})=>run('home_action',{...a,action,...extra})
  const {request}=act('start',{prompt:'测试题'}).pending
  const reply={request,title:'测试',answer:'回答'}
  assert.throws(()=>act('start',{prompt:'重复'}))
  assert.throws(()=>act('cancel',{request:b.token}))
  assert.deepEqual(run('submit_draft',reply),{saved:true})
  assert.throws(()=>run('submit_draft',reply))
  const {board}=run('get_home',a)
  assert.equal(board.question,'测试题')
  assert.equal(board.answer,'回答')
  assert.throws(()=>run('home_action',{...b,action:'resume',id:board.workspace}))
  assert.equal(act('back').recent.length,1)
  const other=act('start',{prompt:'取消'}).pending
  act('cancel',{request:other.request})
  assert.throws(()=>run('submit_draft',{...reply,request:other.request}))
  assert.equal(act('resume',{id:board.workspace}).board.workspace,board.workspace)
})

test('连续起稿三份，拒绝重复回传并保留每份文稿',t=>{
  const store=createStore(':memory:','tester','series')
  t.after(()=>store.close())
  const {run}=store
  const home=run('open_home',{})
  const act=(action,extra={})=>run('home_action',{...home,action,...extra})
  const ids=[]
  for(const n of [11,12,13]){
    const prompt='求和 '+n
    const {request}=act('start',{prompt}).pending
    const draft={request,title:prompt,answer:String(n*(n+1)/2)}
    run('submit_draft',draft)
    assert.throws(()=>run('submit_draft',draft))
    const {board}=run('get_home',home)
    assert.equal(board.question,prompt)
    ids.push(board.workspace)
    assert.equal(act('back').recent.length,ids.length)
  }
  assert.equal(new Set(ids).size,3)
  assert.equal(act('resume',{id:ids[0]}).board.answer,'66')
})

test('失败、过期和重试按请求隔离，重开时保留原问题',t=>{
  const store=createStore(':memory:','tester','retry')
  t.after(()=>store.close())
  const {run}=store
  const home=run('open_home',{})
  const start=(request)=>run('home_action',{...home,action:'start',prompt:'求和',request}).pending
  const a=start()
  run('fail_draft',{request:a.request,reason:'generation_failed'})
  assert.equal(run('get_home',home).pending.reason,'generation_failed')
  const reply=request=>run('submit_draft',{request,title:'新稿',answer:'答案'})
  assert.throws(()=>reply(a.request))
  const b=start(a.request)
  assert.throws(()=>start(a.request))
  assert.throws(()=>run('home_action',{...home,action:'cancel',request:a.request}))
  t.mock.method(Date,'now',()=>b.expires)
  assert.throws(()=>reply(b.request))
  const expired=run('get_home',home).pending
  assert.equal(expired.reason,'timeout')
  assert.equal(expired.prompt,'求和')
  const c=start(b.request)
  assert.throws(()=>reply(b.request))
  reply(c.request)
  assert.equal(run('get_home',home).recent.length,1)
})
