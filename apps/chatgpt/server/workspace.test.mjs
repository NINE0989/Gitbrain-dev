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
