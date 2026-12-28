import {test,expect,type Page} from '@playwright/test'
import {pack} from '@gitbrain/bridge'

async function mountArchive(page:Page) {
  const packets:unknown[] = []
  const path = '../apps/dsh/archive.mjs'
  const {registerArchive} = await import(path)
  const records = new Map()
  let handler!:(req:Request)=>Promise<Response>
  const workspace = crypto.randomUUID()
  await registerArchive({workspaceRegistry:{get:(id:string)=>id===workspace},effect:()=>{},storageDomain:{async open(){return {table:()=>({
    entries:()=>records.entries(), get:(key:string)=>records.get(key),
    put:(key:string,data:unknown)=>records.set(key,data), delete:(key:string)=>records.delete(key)
  })}}}},(_path:string,_method:string,fn:typeof handler)=>{handler=fn})
  // Same app, with the plugin build's HTML flag. No dsh profile, login or model.
  await page.route('**/',async route=>{
    const response = await route.fetch()
    await route.fulfill({response,body:(await response.text()).replace('<html ','<html data-dsh="true" ')})
  })
  await page.route('**/archive',async route=>{
    const request = route.request()
    packets.push(request.postDataJSON())
    // The standalone Web build does not inject the dsh panel's workspace header.
    const response = await handler(new Request(request.url(),{method:'POST',body:request.postData(),
      headers:{...request.headers(),'x-gitbrain-workspace':workspace}}))
    await route.fulfill({status:response.status,json:await response.json()})
  })
  await page.goto('/#demo')
  return {packets,records}
}

test('dsh restores an independent canvas, remaps references and rolls back failed copies',async({page})=>{
  const {packets,records}=await mountArchive(page)
  const button = (name:string)=>page.getByRole('button',{name,exact:true})
  const root = page.locator('.paper.root .prose')
  await expect(root).toContainText('用户需求')
  await root.fill('已保存的总稿')
  await button('保存').click()
  await expect(button('版本历史')).toContainText('v2')
  await root.fill('尚未发布的总稿')
  await page.evaluate(raw=>{
    const data = new DataTransfer()
    data.setData('text/plain',raw)
    window.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}))
  },pack({version:1,title:'摘录',text:'子节点原文'}))
  await button('导入为节点').click()
  const child = page.locator('.paper.child .prose')
  await expect(child).toHaveText('子节点原文')
  const oldId = await page.locator('.paper.child').getAttribute('data-id')
  await page.evaluate(id=>{
    localStorage.setItem('gitbrain:branch:1:unrelated:invalid','other-private-topic')
    const branch = {id:crypto.randomUUID(),text:'子节点',before:'',after:'原文',from:1,to:4,
      mark:{tone:'blue',style:'wave'},updated:Date.now(),turns:[{question:'如何验证？',answer:'保留来源。'}]}
    localStorage.setItem('gitbrain:branch:1:'+id+':'+branch.id,JSON.stringify(branch))
    const from={topic:'demo',node:'demo',quote:'总稿',before:'',after:''}
    for (const topic of ['demo',crypto.randomUUID()]) {
      const to={topic,node:id,quote:topic==='demo'?'子节点':'other-private-topic',before:'',after:''}
      const link={from,to,via:'手动',id:crypto.randomUUID()}
      localStorage.setItem('gitbrain:knowledge:1:'+link.id,JSON.stringify(link))
    }
    localStorage.setItem('gitbrain:decisions:1:demo',JSON.stringify([{documentId:'demo',node:id,id:crypto.randomUUID(),
      revision:1,scope:'node',status:'active',value:'保留',reason:'有参考价值',timestamp:Date.now(),
      sources:[{node:'demo',revision:2,label:'原稿',text:'已保存的总稿'}]}]))
  },oldId)
  await button('打开侧边栏').click()
  await button('设置').click()
  await button('画布备份').click()
  await button('备份当前画布').click()
  await expect(button('恢复为副本')).toBeVisible()
  expect(JSON.stringify(packets)).not.toContain('other-private-topic')
  expect(records.size).toEqual(1)
  await page.screenshot({path:test.info().outputPath('archive.png')})
  await page.setViewportSize({width:390,height:810})
  await expect(button('恢复为副本')).toBeInViewport()
  await expect.poll(()=>page.locator('.gb-archive').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({path:test.info().outputPath('archive-narrow.png')})
  await page.setViewportSize({width:1280,height:720})
  const before = await page.evaluate(async()=>{
    const put = Storage.prototype.setItem
    Storage.prototype.setItem = function(key,value) {
      if (key.startsWith('gitbrain:branch:1:')) {
        Storage.prototype.setItem = put
        throw new DOMException('模拟空间不足','QuotaExceededError')
      }
      put.call(this,key,value)
    }
    return {db:await indexedDB.databases(),keys:Object.keys(localStorage).sort()}
  })
  await button('恢复为副本').click()
  await expect(page.locator('.gb-archive [role=alert]')).toBeVisible()
  expect(await page.evaluate(async()=>({db:await indexedDB.databases(),keys:Object.keys(localStorage).sort()}))).toEqual(before)
  await button('恢复为副本').click()
  await button('打开副本').click()
  await button('保留草稿离开').click()
  await expect(page).not.toHaveURL(/#demo$/)
  await expect(root).toHaveText('尚未发布的总稿')
  await expect(child).toHaveText('子节点原文')
  const id = await page.locator('.paper.child').getAttribute('data-id')
  expect(id).not.toBe(oldId)
  const topic = new URL(page.url()).hash.slice(1)
  const result = await page.evaluate(({topic,id})=>({
    decisions:JSON.parse(localStorage.getItem('gitbrain:decisions:1:'+topic)!),
    links:Object.keys(localStorage).filter(k=>k.startsWith('gitbrain:knowledge:1:'))
      .map(k=>JSON.parse(localStorage.getItem(k)!)).filter(row=>row.from.topic===topic),
    parent:JSON.parse(localStorage.getItem('gitbrain:canvas:'+topic+':'+id)!).parent,
    branches:Object.keys(localStorage).filter(k=>k.startsWith('gitbrain:branch:1:'+id+':'))
  }),{topic,id})
  expect(result.decisions[0].node).toBe(id)
  expect(result.decisions[0].sources[0].node).toBe(topic)
  expect(result.parent).toBe(topic)
  expect(result.branches).toHaveLength(1)
  expect(result.links).toMatchObject([{from:{topic,node:topic},to:{topic,node:id}}])
  expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).mark,result.branches[0]!)).toEqual({tone:'blue',style:'wave'})
  await expect(button('版本历史')).toContainText('v2')
  await button('保存').click()
  await expect(button('版本历史')).toContainText('v3')
  await page.goto('/#demo')
  await expect(root).toHaveText('尚未发布的总稿')
  // The dsh panel returns to the last active child. Versions are per node.
  await expect(page.locator('.paper.current .prose')).toHaveText('子节点原文')
  await root.click()
  await expect(button('版本历史')).toContainText('v2')
  await page.evaluate(()=>{location.hash=''})
  await button('保留草稿离开').click()
  await button('打开侧边栏').click()
  await button('设置').click()
  await button('画布备份').click()
  await expect(button('备份当前画布')).toHaveCount(0)
  await button('恢复为副本').click()
  await button('打开副本').click()
  await expect(page).not.toHaveURL(new RegExp('#'+topic+'$'))
  await expect(root).toHaveText('尚未发布的总稿')
  await expect(button('版本历史')).toContainText('v2')
})

test('restored paragraph sources point to the copied node in both saved versions and pending edits',async({page})=>{
  const {records}=await mountArchive(page)
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const root=page.locator('.paper.root')
  const child=page.locator('.paper.child')
  await expect(root.locator('.prose')).toContainText('用户需求')
  await page.getByLabel('Markdown 源码').click()
  await page.getByLabel('Markdown 正文').fill('总稿结论')
  await page.getByLabel('Markdown 源码').click()
  await page.evaluate(raw=>{
    const data=new DataTransfer()
    data.setData('text/plain',raw)
    window.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}))
  },pack({version:1,title:'依据',text:'在场记录'}))
  await button('导入为节点').click()
  await expect(child.locator('.prose')).toHaveText('在场记录')
  const original=await child.getAttribute('data-id')
  await page.getByTitle('适应全部节点').click()
  await root.getByTitle('居中阅读').click()
  const line=root.locator('.prose p').first()
  await line.click()
  await button('为本段添加来源').click()
  await page.locator('.trace-picker button').filter({hasText:'在场记录'}).click()
  await button('确认来源').click()
  const badge=root.locator('.source-badge')
  await expect(badge).toHaveText('来源 1')
  await button('保存').click()
  await expect(button('版本历史')).toContainText('v2')
  await line.click()
  await page.keyboard.press('End')
  await page.keyboard.insertText('补充')
  await expect(badge).toHaveText('待核对')
  const archive=async()=>{
    await button('打开侧边栏').click()
    await button('设置').click()
    await button('画布备份').click()
    await button('备份当前画布').click()
  }
  await archive()
  await button('恢复为副本').click()
  await button('打开副本').click()
  await button('保留草稿离开').click()
  await expect(page).not.toHaveURL(/#demo$/)
  await expect(child.locator('.prose')).toHaveText('在场记录')
  const copy=await child.getAttribute('data-id')
  expect(copy).not.toBe(original)
  await expect(badge).toHaveText('待核对')
  await badge.click()
  await expect(page.locator('.source-lens path')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await archive()
  await expect(page.locator('.gb-archive')).toContainText('已在 dsh 中保存 2 个节点')
  // Re-export exercises the data actually read back from IndexedDB and storage.
  const items=[...records.values()]
  expect(items).toHaveLength(2)
  for (const [i,nodeId] of [original,copy].entries()) {
    const first=items[i].snapshot.nodes[0]
    for (const doc of [first.versions[1].content, first.draft]) {
      const trace=doc.body.content[0].attrs.trace
      expect(trace).toMatchObject({original:'总稿结论',chosen:[0]})
      expect(doc.materials[trace.key]).toMatchObject([{node:nodeId,text:'在场记录'}])
    }
  }
})

test('dsh cannot archive partial streaming output',async({page})=>{
  await page.route('**/',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:(await response.text()).replace('<html ','<html data-dsh="true" ')})
  })
  let saved=false
  await page.route('**/archive',route=>{
    if (route.request().postDataJSON().action==='save') saved=true
    return route.fulfill({json:[]})
  })
  await page.route('**/model',route=>route.fulfill({json:{model:'local'}}))
  let resume!:()=>void
  const gate=new Promise<void>(resolve=>{resume=resolve})
  await page.route('**/assist',async route=>{
    await gate
    await route.fulfill({contentType:'application/x-ndjson',body:'{"delta":"完整稿"}\n{"done":true}\n'})
  })
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await page.goto('/')
  await page.getByLabel('开启话题').fill('夜班车示例')
  await button('发送话题').click()
  try {
    await expect(page.getByLabel('停止写入')).toBeVisible()
    await button('打开侧边栏').click()
    await button('设置').click()
    await button('画布备份').click()
    await button('备份当前画布').click()
    await expect(page.locator('.gb-archive [role=alert]')).toContainText('正在写入')
    expect(saved).toBe(false)
  } finally {resume()}
  await button('关闭').click()
  await expect(page.locator('.paper.root .prose')).toContainText('完整稿')
})
