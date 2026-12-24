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
