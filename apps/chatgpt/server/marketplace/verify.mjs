import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { join,resolve } from 'node:path'
import { existsSync,readFileSync,writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const [action, version, catalog]=process.argv.slice(2)
const cwd=process.cwd()
if(resolve(process.env.CODEX_HOME)!==join(cwd,'isolated')||resolve(process.env.LOCALAPPDATA)!==join(cwd,'profile'))throw Error('Use isolated test paths only')
const env={...process.env}
for(const key of Object.keys(env))if(key.toLowerCase()==='path')delete env[key]
env.Path=[env.SystemRoot,join(env.SystemRoot,'System32'),join(env.SystemRoot,'System32/WindowsPowerShell/v1.0')].join(';')
if(action==='upgrade'||action==='reconcile')env.Path=process.env.Path??process.env.PATH
const child=spawn(process.env.GB_CLI,['app-server'],{windowsHide:true,env})
const requests=new Map()
let seq=0
const input=createInterface({input:child.stdout})
child.stderr.on('data',b=>{if(/startup failed|gitbrain24/i.test(b))console.error(String(b).slice(0,250))})
input.on('line',s=>{
  const m=JSON.parse(s)
  const handler=requests.get(m.id)
  if(handler){requests.delete(m.id);if(m.error)handler.reject(Error(m.error.message));else handler.resolve(m.result)}
})
function rpc(method,params){
  return new Promise((resolve,reject)=>{
    const id=++seq
    requests.set(id,{resolve,reject})
    child.stdin.write(JSON.stringify({id,method,params})+'\n')
  })
}
const timer=setTimeout(()=>{child.kill();process.exitCode=1},100000)
try{
  await rpc('initialize',{clientInfo:{name:'gitbrain_qa',version:'1.0'},capabilities:{experimentalApi:true}})
  child.stdin.write('{"method":"initialized"}\n')
  if(action==='catalog'||action==='refresh'){
    const result=await rpc('plugin/list',{marketplaceKinds:['local'],forceRefetch:action==='refresh'})
    const m=result.marketplaces.find(x=>x.name==='gitbrain-team')
    const p=m.plugins.find(x=>x.name==='gitbrain')
    console.log(m.name,p.name,p.installed,p.version,p.localVersion,p.interface?.shortDescription)
    assert.equal(p.installPolicy,'AVAILABLE')
    if(version)assert.equal(p.localVersion,version)
  }else if(action==='prompts'){
    const {plugin}=await rpc('plugin/read',{marketplacePath:resolve(catalog),pluginName:'gitbrain'})
    assert.equal(plugin.summary.localVersion,version)
    const prompts=plugin.summary.interface.defaultPrompt
    assert.equal(prompts.length,3)
    assert.ok(prompts[2].includes('codex plugin marketplace upgrade gitbrain-team'))
  }else if(action==='upgrade'){
    const result=await rpc('marketplace/upgrade',{marketplaceName:'gitbrain-team'})
    assert.deepEqual(result.errors,[])
    console.log(result.selectedMarketplaces)
  }else if(action==='reconcile'){
    console.log(await rpc('plugin/reconcile',{reason:'GitBrain QA'}))
  }else if(action==='install'){
    await rpc('plugin/install',{marketplacePath:resolve(catalog),pluginName:'gitbrain'})
  }else if(action==='remove'){
    await rpc('plugin/uninstall',{pluginId:'gitbrain@gitbrain-team'})
  }else{
    const server='gitbrain24'
    const s=(await rpc('mcpServerStatus/list',{})).data.find(d=>d.name===server)
    if(action==='absent')assert.equal(s,undefined)
    else{
      const expected=version.split('-')[0]==='0.24.0'?17:['0.24.1','0.24.2','0.24.3-rc.1'].includes(version)?18:19
      assert.equal(Object.keys(s.tools).length,expected)
      const uri=s.tools.open_workspace._meta.ui.resourceUri
      assert.ok(uri.endsWith('workspace-'+version+'.html'),uri)
      console.log('loaded',uri)
      const {thread}=await rpc('thread/start',{ephemeral:true,cwd})
      const threadId=thread.id
      const read=await rpc('mcpServer/resource/read',{server,threadId,uri})
      assert.ok(read.contents[0].text.includes('absorb-dialog'))
      async function tool(tool,args){
        const r=await rpc('mcpServer/tool/call',{server,threadId,tool,arguments:args})
        if(r.isError||!r._meta?.board)throw Error('Unexpected response: '+Object.keys(r))
        return r._meta.board
      }
      const ref=join(cwd,'test-ref.local.json')
      if(action==='write'){
        const {workspace,key}=await tool('open_workspace',{title:'v24 安装验收',question:'2+3',answer:'5'})
        writeFileSync(ref,JSON.stringify({workspace,key}))
      }
      const b=await tool('get_workspace',JSON.parse(readFileSync(ref)))
      assert.equal(b.answer,'5');assert.equal(b.title,'v24 安装验收')
      if(s.tools.legacy_documents){
        const call=(tool,args)=>rpc('mcpServer/tool/call',{server,threadId,tool,arguments:args})
        const {token}= (await call('open_home',{}))._meta.home
        const lib=(await call('legacy_documents',{token,action:'list'}))._meta.library
        assert.ok(Array.isArray(lib.items))
        console.log('library',lib.items.length)
        if(lib.items.length){
          const id=lib.items[0].id
          await call('legacy_documents',{token,action:'open',id})
          assert.equal((await call('get_home',{token}))._meta.home.board.workspace,id)
        }
      }
      console.log(Object.keys(s.tools).length,'tools, widget and saved document OK')
      if(action==='remove-live'){
        await rpc('plugin/uninstall',{pluginId:'gitbrain@gitbrain-team'})
        console.log('uninstalled in the same app-server after live tool calls')
      }
    }
  }
  console.log('PASS',action)
}finally{clearTimeout(timer);child.stdin.end()}
