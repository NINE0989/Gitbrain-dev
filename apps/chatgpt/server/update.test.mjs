import test from 'node:test'
import assert from 'node:assert/strict'
import {compare,updater} from './marketplace/update.mjs'

const token=crypto.randomUUID()
const check={action:'check',token}
const install=ticket=>({action:'install',token,ticket})
function setup(){
  let current='0.24.3',count=0
  const io={
    installed:async()=>current,
    latest:async()=>({latest:'0.24.4',revision:'a',notes:['新版本']}),
    head:async()=>'a',
    upgrade:async()=>{count++;current='0.24.4'}
  }
  return {io,run:updater(current,io),calls:()=>count}
}
test('numeric versions, stable over RC, no downgrade or preview offers',async()=>{
  assert.ok(compare('0.24.10','0.24.9')>0)
  assert.ok(compare('0.24.3','0.24.3-rc.2')>0)
  assert.throws(()=>compare('bad','0.24.3'))
  const {io,run}=setup()
  for(const latest of ['0.24.2','0.24.3','0.24.5-rc.2']){
    io.latest=async()=>({latest})
    assert.equal((await run(check)).ticket,undefined)
  }
})
test('only the checking home can confirm once, and the installed version is read back',async()=>{
  const {run,calls}=setup()
  const {ticket}=await run(check)
  assert.equal(calls(),0)
  await assert.rejects(run({...install(ticket),token:crypto.randomUUID()}))
  assert.equal((await run(install(ticket))).current,'0.24.4')
  await assert.rejects(run(install(ticket)))
  assert.equal(calls(),1)
})
test('offline retry and a different upstream commit require a new check',async()=>{
  const {io,run,calls}=setup()
  const original=io.latest
  io.latest=async()=>{throw Error('offline')}
  await assert.rejects(run(check),/offline/)
  io.latest=original
  const {ticket}=await run(check)
  io.head=async()=>'b'
  await assert.rejects(run(install(ticket)),/版本已变化/)
  assert.equal(calls(),0)
})
test('a failed upgrade does not report success, concurrent checks are rejected',async()=>{
  const {io,run}=setup()
  const pending=run(check)
  await assert.rejects(run(check),/正在/)
  const {ticket}=await pending
  io.upgrade=async()=>{throw Error('interrupted')}
  await assert.rejects(run(install(ticket)),/未确认/)
  assert.ok((await run(check)).ticket)
})
test('derive profile from the actual package, reject unrelated working directories',async()=>{
  const {profile}=await import('./marketplace/update.mjs')
  const {join}=await import('node:path')
  const home=process.cwd()
  assert.equal(profile(join(home,'plugins/cache/gitbrain-team/gitbrain/0.24.3')),home)
  assert.throws(()=>profile(join(home,'plugins/cache/other/gitbrain/0.24.3')))
})
