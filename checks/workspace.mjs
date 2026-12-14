import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'

// Exercise the same owner RPC bridge as the installed client, without writing files.
const createBridge=runInNewContext(readFileSync(new URL('../dsh-adapter/client-bridge.js',import.meta.url),'utf8')+'\ncreateBridge',{AbortSignal,DOMException,setTimeout})
const fixture=(failAt,code,permanent=false)=>{
  const calls=[]
  const bridge=createBridge({connection:{rpc:{async call(_,__,{args:{payload:{op,key}}}){
    calls.push(op)
    if(op!=='workspace')assert.equal(key,'scope-1')
    if(op===failAt&&(permanent||calls.filter(name=>name===op).length===1))
      return code==='offline'?null:{ok:true,value:{error:code}}
    return {ok:true,value:{key:'scope-1',path:'D:/Notes',etag:'known'}}
  }}}})
  return {calls,bridge}
}
for(const op of ['read','workspace']){
  for(const code of ['disk','offline']){
    const {bridge,calls}=fixture(op,code)
    assert.equal((await bridge.read('session')).etag,'known')
    assert.deepEqual(calls,op==='read'?['workspace','read','read']:['workspace','workspace','read'])
  }
}
for(const code of ['owner','path','foreign','workspaceChanged','disk']){
  const {bridge,calls}=fixture('read',code,true)
  await assert.rejects(bridge.read('session'),e=>e.code===code)
  assert.equal(calls.length,code==='disk'?3:2)
}
for(const code of ['disk','offline','conflict']){
  const {bridge,calls}=fixture('save',code)
  await assert.rejects(bridge.save('session','{}','known'),e=>e.code===code)
  assert.deepEqual(calls,['workspace','save'])
}
console.log('PASS workspace cold reads, persistent errors, no replay of failed writes')
