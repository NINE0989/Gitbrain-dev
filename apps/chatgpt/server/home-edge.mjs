import {chromium} from '@playwright/test'
import {listen} from './index.mjs'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const http=listen(0,':memory:')
await once(http,'listening')
const browser=await chromium.launch({channel:'msedge'})
try{
  const page=await browser.newPage({viewport:{width:1250,height:960}})
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>console.error(e.message.slice(0,180)))
  await page.goto('http://127.0.0.1:'+http.address().port)
  await page.evaluate(async()=>{
    initial=await tool('open_home',{})
    await mount()
  })
  const ui=page.frameLocator('iframe')
  const start=ui.getByLabel('开启话题')
  await start.waitFor()
  const wave=ui.locator('.wave')
  const raster=()=>wave.evaluate(el=>el.toDataURL())
  const a=await raster()
  await page.waitForTimeout(350)
  assert.notEqual((await raster())===a,true)
  await ui.getByLabel('暂停动效').click()
  await page.locator('iframe').screenshot({path:'dist/inline-home.png'})
  const submit=ui.getByRole('button',{name:'开始起稿，发送话题'})
  const sent=[]
  page.on('request',req=>{
    if(req.method()==='POST' && req.postDataJSON().params?.name==='home_action' &&
      req.postDataJSON().params.arguments.action==='start')sent.push(req.postDataJSON().params.arguments.prompt)
  })
  await submit.click()
  await ui.getByText('填入示例题').waitFor()
  assert.ok(await start.evaluate(el=>el===document.activeElement))
  await start.fill('   ')
  await start.press('Enter')
  await ui.getByText('填入示例题').click()
  assert.equal(await start.inputValue(),'求 1 到 40 的整数和')
  assert.deepEqual(sent,[])
  await ui.getByText('看示例画布').click()
  await ui.getByText('GitBrain 产品方案',{exact:true}).waitFor()
  await ui.locator('#toHome').click()
  await ui.getByText('空白写作').click()
  const editor=ui.locator('#answer .tiptap')
  await editor.fill('手写测试')
  await ui.locator('#save').click()
  await ui.getByText('已同步',{exact:true}).waitFor()
  await ui.locator('#toHome').click()
  await ui.locator('.gb-continue').click()
  await ui.getByText('手写测试',{exact:true}).waitFor()
  await ui.locator('#toHome').click()
  await start.fill('解 x² = x')
  await submit.click()
  await ui.locator('.gb-handoff').waitFor()
  await ui.locator('#title').filter({hasText:'非负方程'}).waitFor()
  await ui.locator('.gb-handoff').waitFor({state:'hidden'})
  assert.equal(await ui.locator('#question .tiptap').innerText(),'解 x² = x')
  assert.equal(await ui.locator('#answer .tiptap').innerText(),'0 和 1')
  assert.deepEqual(sent,['解 x² = x'])
  await ui.locator('#lines [data-child] path').first().waitFor({state:'attached'})
  assert.equal(await ui.locator('.paper').count(),2)
  await page.evaluate(()=>mount())
  await ui.locator('#title').filter({hasText:'非负方程'}).waitFor()
  await ui.locator('.gb-handoff').waitFor({state:'hidden'})
  await ui.locator('#toHome').click()
  // Simulate an explicit failure and a missing model callback in the test host.
  let replies=0
  await page.route('**/mcp',async route=>{
    const data=route.request().postDataJSON()
    if(data.params?.name!=='submit_draft')return route.continue()
    if(++replies===1){
      const {request}=data.params.arguments
      data.params={name:'fail_draft',arguments:{request,reason:'generation_failed'}}
      return route.continue({postData:JSON.stringify(data)})
    }
    return route.fulfill({json:{jsonrpc:'2.0',id:data.id,result:{content:[]}}})
  })
  await start.fill('模拟失败')
  await submit.click()
  await ui.getByText(/Codex 未能生成/).waitFor()
  await ui.getByText('返回修改').click()
  assert.equal(await start.inputValue(),'模拟失败')
  await start.fill('模拟超时')
  await page.route('**/mcp',async route=>{
    const data=route.request().postDataJSON()
    if(data.params?.name!=='get_home' || data.params.arguments.rendered)return route.fallback()
    const response=await route.fetch()
    const json=await response.json()
    const pending=json.result._meta.home.pending
    if(pending?.prompt==='模拟超时')pending.reason='timeout'
    await route.fulfill({response,json})
  })
  await submit.click()
  await ui.getByText(/等待超时/).waitFor()
  await page.unroute('**/mcp')
  assert.equal(replies,2)
  await ui.getByRole('button',{name:'重新起稿'}).click()
  await ui.locator('#title').filter({hasText:'非负方程'}).waitFor()
  await ui.locator('.gb-handoff').waitFor({state:'hidden'})
  assert.equal(await ui.locator('#question .tiptap').innerText(),'模拟超时')
  assert.deepEqual(sent,['解 x² = x','模拟失败','模拟超时','模拟超时'])
  console.log('PASS explicit failure / edit / timeout / retry and automatic navigation')
  console.log('PASS home, motion, demo, blank edit and reopen, draft, remount')
}finally{await browser.close();http.close()}
