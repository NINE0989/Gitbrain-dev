import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore } from './workspace.mjs'

const sample = { title:'条件', question:'① x > 0 ② x > 0', answer:'x > 0 时为 1' }
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(),'gb-test-'))
  const file = join(dir,'board.sqlite')
  const store = createStore(file,'u','p')
  t.after(() => { store.close(); rmSync(dir,{recursive:true}) })
  const { run } = store
  const { workspace, key } = run('open_workspace',sample)
  const access = { workspace, key }
  const selection = { ...access, node:'question', revision:0, start:2, quote:'x > 0', prompt:'改成 x ≥ 0 呢' }
  const begin = () => run('begin_branch',selection).branches.at(-1).request
  const target = { workspace, request:begin(), node:'question', revision:0 }
  const stage = { ...target, reply:'0 和 1', replacement:'x ≥ 0' }
  const decision = { ...target, key, accept:true }
  return { file, run, access, begin, stage, decision }
}
test('仅替换第一处，重复确认不重复写入，重新连接后保持版本', t => {
  const {file,run,access,stage,decision} = setup(t)
  assert.deepEqual(run('stage_proposal',stage),{ staged:true })
  assert.equal(run('get_workspace',access).question,sample.question)
  const accepted = run('decide_proposal',decision)
  assert.equal(accepted.question,'① x ≥ 0 ② x > 0')
  assert.equal(accepted.answer,sample.answer)
  assert.equal(run('decide_proposal',decision).revision,1)
  const reopened = createStore(file,'u','p')
  try { assert.deepEqual(reopened.run('get_workspace',access),accepted) }
  finally { reopened.close() }
})
test('拒绝后无法再确认，拒绝保留条件', t => {
  const {run,stage,decision} = setup(t)
  run('stage_proposal',stage)
  const result = run('decide_proposal',{...decision,accept:false})
  assert.equal(result.question,sample.question)
  assert.equal(result.revision,0)
  assert.throws(() => run('decide_proposal',decision))
})
test('改写或重试会使旧请求过期', t => {
  const {run,access,begin,stage,decision} = setup(t)
  const request = begin()
  assert.throws(() => run('stage_proposal',stage))
  run('stage_proposal',{...stage,request})
  run('save_document',{...access,node:'question',revision:0,body:'新题'})
  assert.throws(() => run('decide_proposal',{...decision,request}))
  assert.equal(run('get_workspace',access).question,'新题')
})
test('校验用户、项目、画布、选区、节点、版本和确认凭证', t => {
  const {file,run,access,stage,decision} = setup(t)
  for (const [user,project] of [['other','p'],['u','other']]) {
    const other = createStore(file,user,project)
    try { assert.throws(() => other.run('get_workspace',access)) }
    finally { other.close() }
  }
  const second = run('open_workspace',sample)
  assert.throws(() => run('begin_branch',{...access,node:'answer',revision:0,start:1,quote:'x > 0',prompt:'改'}))
  for (const change of [{workspace:second.workspace},{node:'answer'},{revision:1}]) {
    assert.throws(() => run('stage_proposal',{...stage,...change}))
  }
  run('stage_proposal',stage)
  assert.throws(() => run('decide_proposal',{...decision,key:second.key}))
  assert.equal(run('get_workspace',second).branches.length,0)
})

function linkedReview(t) {
  const fixture = setup(t)
  const {run,stage,decision} = fixture
  run('stage_proposal',{...stage,linkedAnswer:'新解答'})
  const updated = run('decide_proposal',decision)
  assert.equal(updated.revision,1)
  assert.equal(updated.answer,sample.answer)
  const next = updated.branches.at(-1)
  assert.equal(next.status,'review')
  assert.equal(next.linkedTo,stage.request)
  assert.equal(next.quote,sample.answer)
  assert.deepEqual(run('decide_proposal',decision),updated)
  const confirm = {...decision,request:next.request,revision:1,node:'answer'}
  return {...fixture,confirm,updated}
}

test('重开后可单独确认关联解答，重复采纳只更新一次', t => {
  const {file,access,updated,confirm} = linkedReview(t)
  const reopened = createStore(file,'u','p')
  try {
    assert.deepEqual(reopened.run('get_workspace',access),updated)
    const result = reopened.run('decide_proposal',confirm)
    assert.equal(result.answer,'新解答')
    assert.equal(result.question,updated.question)
    assert.equal(result.revision,2)
    assert.deepEqual(reopened.run('decide_proposal',confirm),result)
  } finally { reopened.close() }
})

test('拒绝关联解答后保留新题与旧解答', t => {
  const {run,confirm,updated} = linkedReview(t)
  const result = run('decide_proposal',{...confirm,accept:false})
  assert.equal(result.question,updated.question)
  assert.equal(result.answer,sample.answer)
  assert.equal(result.revision,1)
  assert.throws(() => run('decide_proposal',confirm))
})

for (const node of ['question','answer']) {
  test('编辑 ' + node + ' 后旧关联解答无法覆盖手动修改', t => {
    const {run,access,confirm} = linkedReview(t)
    run('save_document',{...access,node,revision:1,body:'手动修改'})
    assert.throws(() => run('decide_proposal',confirm))
    assert.equal(run('get_workspace',access)[node],'手动修改')
  })
}

test('题目未变化时不创建关联审阅或空版本', t => {
  const {run,stage,decision} = setup(t)
  run('stage_proposal',{...stage,replacement:'x > 0',linkedAnswer:'新解答'})
  const result = run('decide_proposal',decision)
  assert.equal(result.revision,0)
  assert.equal(result.branches.length,1)
  assert.equal(result.answer,sample.answer)
})

test('分支独立编辑、嵌套追问和布局与正文版本隔离', t => {
  const {run,access,stage,decision} = setup(t)
  const card = stage.request
  assert.throws(()=>run('fork_node',{...access,request:card}))
  run('stage_proposal',stage)
  const first=run('fork_node',{...access,request:card})
  assert.equal(first.cards[card].body,stage.reply)
  const layout=run('layout_node',{...access,card,position:{x:900,y:150},width:330,collapsed:true})
  assert.equal(layout.revision,0)
  assert.equal(layout.branches[0].status,'review')
  assert.throws(()=>run('layout_node',{...access,card,width:1}))
  assert.throws(()=>run('fork_node',{...access,key:card,request:card}))
  run('decide_proposal',decision)
  const target={...access,node:'answer',card,revision:1}
  run('save_document',{...target,body:'独立文稿'})
  const state=run('fork_node',{...access,request:card})
  assert.equal(state.cards[card].body,'独立文稿')
  assert.equal(state.answer,sample.answer)
  assert.equal(state.branches[0].reply,stage.reply)
  const next=run('begin_branch',{...target,revision:2,start:0,quote:'独立',prompt:'替换'})
  const request=next.branches.at(-1).request
  const args={workspace:access.workspace,node:'answer',request,revision:2}
  run('stage_proposal',{...args,reply:'三级文稿',replacement:'下一层'})
  run('fork_node',{...access,request})
  const result=run('decide_proposal',{...args,key:access.key,accept:true})
  assert.equal(result.cards[request].parent,card)
  assert.equal(result.cards[card].body,'下一层文稿')
  assert.equal(result.cards[request].body,'三级文稿')
  assert.equal(result.answer,sample.answer)
  assert.deepEqual(result.layout,layout.layout)
  const reset=run('reset_positions',access)
  assert.deepEqual(reset.layout[card],{width:330,collapsed:true})
  assert.equal(reset.revision,result.revision)
  assert.deepEqual(reset.cards,result.cards)
})

test('AI 回传自动生成唯一分支，删除与恢复不改正文，过期提案不可再采纳',t=>{
  const {run,access,stage,decision}=setup(t)
  run('stage_proposal',stage)
  const read=()=>run('get_workspace',access)
  const first=read()
  assert.deepEqual(Object.keys(first.cards),[stage.request])
  assert.equal(first.cards[stage.request].body,stage.reply)
  assert.throws(()=>run('stage_proposal',stage))
  assert.deepEqual(read(),first)
  const remove={...access,request:stage.request,revision:0,restore:false}
  assert.throws(()=>run('archive_branch',{...remove,key:stage.request}))
  assert.throws(()=>run('archive_branch',{...remove,revision:1}))
  const deleted=run('archive_branch',remove)
  assert.equal(deleted.question,sample.question)
  assert.equal(deleted.answer,sample.answer)
  assert.equal(deleted.revision,0)
  assert.equal(deleted.branches[0].status,'stale')
  assert.equal(Object.keys(deleted.cards).length,0)
  assert.throws(()=>run('decide_proposal',decision))
  assert.throws(()=>run('fork_node',remove))
  const restored=run('archive_branch',{...remove,restore:true})
  assert.deepEqual(restored.cards,first.cards)
  assert.throws(()=>run('decide_proposal',decision))
})
