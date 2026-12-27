import {chromium} from '@playwright/test'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'

const {CODEX_HOME,LOCALAPPDATA}=process.env
assert.equal(resolve(CODEX_HOME),join(process.cwd(),'isolated'))
assert.equal(resolve(LOCALAPPDATA),join(process.cwd(),'profile'))
assert.equal(process.env.GIT_CONFIG_KEY_0,'url.'+new URL('file:///'+join(process.cwd(),'remote.git').replaceAll('\\','/')).href+'.insteadOf')
const plugin=join(CODEX_HOME,'plugins/cache/gitbrain-team/gitbrain',process.argv[2])
const html=readFileSync(join(plugin,'workspace.html'),'utf8')
const c=new Client({name:'local-qa',version:'1'})
let browser
try{
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(CODEX_HOME|LOCALAPPDATA|GIT_CONFIG_.+|PATH|TEMP|TMP|APPDATA|USERPROFILE|SystemRoot|ProgramFiles.*|windir|COMSPEC|PATHEXT|SystemDrive|HOMEDRIVE|HOMEPATH|ALLUSERSPROFILE|ProgramData|USERNAME|PROCESSOR_ARCHITECTURE)$/i.test(k)))
 await c.connect(new StdioClientTransport({command:join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),args:['-NoLogo','-NoProfile','-NonInteractive','-File','./start.ps1'],cwd:plugin,env}))
 const home=(await c.callTool({name:'open_home',arguments:{}}))._meta.home
 browser=await chromium.launch({channel:'msedge',headless:true})
 const page=await browser.newPage({offline:true})
 await page.route('**/*',route=>route.abort())
 page.setDefaultTimeout(60000)
 let installs=0
 await page.exposeFunction('call',async p=>{
   const r=await c.callTool(p,undefined,{timeout:140000})
   if(p.name==='plugin_update'){
     if(p.arguments.action==='install')installs++
     console.log(p.arguments.action,r.isError?r.content[0].text:[r._meta.update.current,r._meta.update.latest])
   }
   return r
 })
 await page.evaluate(({html,home})=>{
   const frame=document.createElement('iframe')
   frame.width='1000';frame.height='800'
   window.addEventListener('message',async e=>{
     const {id,method,params}=e.data
     const send=msg=>frame.contentWindow.postMessage({jsonrpc:'2.0',...msg},'*')
     if(method==='ui/initialize')send({id,result:{protocolVersion:params.protocolVersion,hostInfo:{name:'QA',version:'1'},hostCapabilities:{},hostContext:{displayMode:'inline'}}})
     else if(method==='ui/notifications/initialized')send({method:'ui/notifications/tool-result',params:{content:[],_meta:{home}}})
     else if(method==='tools/call')send({id,result:await window.call(params)})
     else if(id!=null)send({id,result:{}})
   })
   document.body.append(frame)
   frame.srcdoc=html
 },{html,home})
 const ui=page.frameLocator('iframe')
 const click=text=>ui.getByText(text,{exact:true}).click()


 const dialog=ui.locator('.gb-updates')
 const check=async()=>{
    await ui.getByRole('button',{name:'检查更新',exact:true}).click()
    await dialog.locator('.gb-update-primary').waitFor()
    console.log(await dialog.innerText())
    assert.equal(await dialog.locator('li').count(),3)
 }
 await check()
 if(process.argv[2].includes('rc')){
    await click('取消')
    assert.equal(installs,0)
    await check()
    await click('确认更新')
    await dialog.locator('.gb-update-primary').waitFor()
    console.log(await dialog.innerText())
    assert.equal(await dialog.locator('h2').innerText(),'更新已安装')
    assert.equal(installs,1)
 }else{
    assert.equal(await dialog.locator('h2').innerText(),'已是最新版本')
    assert.equal(installs,0)
 }
 await click('关闭')
 console.log('PASS')
}finally{await browser?.close();await c.close()}
