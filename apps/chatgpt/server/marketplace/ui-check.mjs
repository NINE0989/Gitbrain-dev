import {chromium} from '@playwright/test'
import {join} from 'node:path'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createStore} from '../workspace.mjs'
import {legacyLibrary} from './legacy.mjs'

const html=readFileSync(process.argv[2],'utf8')
const temp=mkdtempSync(join(tmpdir(),'gb-ui-'))
const source=join(temp,'old.sqlite'),dest=join(temp,'new.sqlite')
const old=createStore(source,'local','codex')
old.run('open_workspace',{title:'迁移演示',question:'示例问题',answer:'已恢复正文'})
old.close()
const store=createStore(dest,'local','codex')
const library=legacyLibrary(dest,async()=>source)
const home=store.run('open_home',{})
let browser
try{
 browser=await chromium.launch({channel:'msedge',headless:true})
 const page=await browser.newPage()
 page.setDefaultTimeout(6500)
 page.on('pageerror',e=>console.error(e.message.slice(0,100)))
 await page.exposeFunction('call',async({name,arguments:a})=>{
   const meta=name==='legacy_documents'?{library:await library(a)}:name==='get_home'?{home:{...store.run(name,a),legacy:true}}:{board:store.run(name,a)}
   return {content:[],_meta:meta}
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
 await click('旧版文稿')
 await click('选择 v23 数据库')
 await ui.getByText('已导入 1 份，跳过 0 份。').waitFor()
 await click('选择 v23 数据库')
 await ui.getByText('已导入 0 份，跳过 1 份。').waitFor()
 await click('迁移演示')
 await ui.locator('#answer .tiptap').getByText('已恢复正文').waitFor()
 console.log('PASS packaged UI, simulated host and file selection')
}finally{await browser?.close();store.close();rmSync(temp,{recursive:true})}
