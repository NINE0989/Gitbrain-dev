import { chromium } from '@playwright/test'
import { listen } from './index.mjs'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const server = listen(0, ':memory:')
await once(server, 'listening')
const browser = await chromium.launch({ channel:'msedge' })
try {
  console.log('Edge', browser.version())
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  const messages = []
  await page.exposeFunction('captureMessage', (method, params) => messages.push({method,params}))
  await page.addInitScript(() => {
    if (window === window.top) window.addEventListener('message', event => {
      const {data} = event
      if (window.dropReply && data.method === 'ui/message') {
        event.stopImmediatePropagation()
        event.source.postMessage({jsonrpc:'2.0',id:data.id,result:{}},'*')
        return
      }
      if (window.rejectContext && data.method === 'ui/update-model-context') {
        event.stopImmediatePropagation()
        event.source.postMessage({jsonrpc:'2.0',id:data.id,error:{code:-32601,message:'unsupported'}},'*')
        return
      }
      if (['ui/update-model-context','ui/message'].includes(data.method)) window.captureMessage(data.method,data.params)
    })
  })
  page.on('pageerror', e => console.error(e.message))
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text().slice(0,300)) })
  await page.goto('http://127.0.0.1:' + server.address().port)
  const ui = page.frameLocator('iframe')
  const field = ui.locator('#question .tiptap')
  let blurFirst=true
  const sendQuestion = async () => {
    if(blurFirst){
      blurFirst=false
      await field.evaluate(el=>{
        const text=el.querySelector('p').firstChild
        const start=text.data.indexOf('x > 0')
        window.getSelection().setBaseAndExtent(text,start+5,text,start)
        el.blur()
      })
      assert.equal(await field.evaluate(el=>document.activeElement===el),false)
    }else{
      await field.focus()
      await field.press('Control+End')
      for (let i=0;i<5;i++) await field.press('Shift+ArrowLeft')
    }
    await ui.locator('#quote').getByText('x > 0',{exact:true}).waitFor()
    await ui.locator('#composer[data-side]').waitFor()
    assert.ok(await ui.locator('#composer').evaluate(box=>{
      const r=box.getBoundingClientRect()
      return getComputedStyle(box).position==='fixed' && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight
    }))
    await ui.locator('#prompt').fill('改成 x ≥ 0 呢')
    await ui.locator('#ask').click()
    await ui.getByText('等待 ChatGPT 回复，提案将自动显示').waitFor()
    await ui.locator('.pending .skeleton').waitFor()
    assert.ok(await ui.locator('#composer').isHidden())
    assert.equal(await page.locator('output').textContent(),'关于「x > 0」，改成 x ≥ 0 呢\n请用 GitBrain 的 stage_proposal 将本次建议回写原画布，供我审阅。')
    const [context,message] = messages.slice(-2)
    assert.equal(context.method,'ui/update-model-context')
    const routing = JSON.parse(context.params.content[0].text.split('\n').at(-1))
    assert.deepEqual(Object.keys(routing).sort(),['node','prompt','question','quote','request','revision','workspace'])
    assert.equal(message.method,'ui/message')
    assert.deepEqual(message.params.content,[{type:'text',text:'关于「x > 0」，改成 x ≥ 0 呢\n请用 GitBrain 的 stage_proposal 将本次建议回写原画布，供我审阅。'}])
  }
  const ask = async () => {
    await sendQuestion()
    await ui.getByText(/解为 0 和 1/).first().waitFor()
    await ui.locator('#review').waitFor()
  }
  try {
    let initialReads=0
    await page.route('**/mcp',async route=>{
      const data=route.request().postDataJSON()
      if(data.params?.name==='get_workspace' && data.params.arguments.rendered && ++initialReads<3)
        return route.fulfill({json:{jsonrpc:'2.0',id:data.id,error:{code:-32603,message:'首次读取中断'}}})
      return route.continue()
    })
    await page.click('#open')
    await ui.getByText('已同步').waitFor()
    await page.unroute('**/mcp')
    assert.equal(initialReads,3)
    assert.ok(await ui.locator('#boot').isHidden())
    console.log('PASS two initial read failures / recover the same board')
    const original = await field.innerText()
    await ui.locator('#full').click()
    await page.locator('iframe.full').waitFor()
    let simulateFailure = true
    await page.route('**/mcp', async route => {
      if (simulateFailure && route.request().postDataJSON().params?.name === 'get_workspace' && !route.request().postDataJSON().params.arguments.rendered) {
        simulateFailure = false
        return route.fulfill({json:{jsonrpc:'2.0',error:{code:-32603,message:'临时网络错误'}}})
      }
      return route.continue()
    })
    await ask()
    assert.equal(simulateFailure,false)
    await ui.getByText('3 个节点 · 2 条连线').waitFor()
    await ui.locator('.branch-tools #reject').click()
    await ui.getByText(/^已拒绝/).waitFor()
    await ui.getByRole('button',{name:'删除分支'}).click()
    await ui.getByRole('button',{name:'确认删除'}).click()
    await ui.getByText('2 个节点 · 1 条连线').waitFor()
    assert.equal(await field.innerText(),original)
    await ask()
    const oldAnswer = await ui.locator('#answer .tiptap').innerText()
    await ui.getByText('3 个节点 · 2 条连线').waitFor()
    await ui.locator('.paper .branch-mark').waitFor()
    assert.equal(await ui.locator('.paper').count(),3)
    assert.equal(await ui.locator('#lines [data-fallback="true"]').count(),0)
    await ui.locator('.branch-tools #accept').click()
    await ui.getByText('关联解答 · 待审阅').waitFor()
    assert.equal(await field.innerText(),original.replace('>','≥'))
    assert.equal(await ui.locator('#answer .tiptap').innerText(),oldAnswer)
    assert.equal(await ui.locator('#before').textContent(),oldAnswer)
    const updated = await ui.locator('#after').textContent()
    assert.match(updated,/x = 0 或 x = 1/)
    await ui.locator('.branch-tools').getByRole('button',{name:'采用新解答'}).click()
    await ui.getByText('v2',{exact:true}).waitFor()
    await ui.locator('#full').click()
    await page.locator('iframe:not(.full)').waitFor()
    await page.reload()
    await page.click('#reopen')
    await ui.getByText('v2',{exact:true}).waitFor()
    assert.equal(await ui.locator('#answer .tiptap').innerText(),updated)
    assert.equal(await ui.locator('.paper').count(),3)
    assert.equal(await ui.locator('#question .branch-mark').textContent(),'x ≥ 0')
    assert.match(await field.innerText(),/≥/)
    assert.equal(await page.locator('iframe').getAttribute('sandbox'),'allow-scripts')
    const parent=ui.locator('.paper.branch').first()
    const parentId=await parent.getAttribute('data-id')
    const before=messages.filter(m=>m.method==='ui/message').length
    const input=parent.locator('.followup textarea')
    await input.fill('为什么包含零？')
    await input.press('Shift+Enter')
    assert.equal(await input.inputValue(),'为什么包含零？\n')
    await input.dispatchEvent('keydown',{key:'Enter',isComposing:true})
    assert.equal(messages.filter(m=>m.method==='ui/message').length,before)
    await parent.locator('.followup button').click()
    await ui.locator('.pending .skeleton').waitFor()
    await ui.getByText('4 个节点 · 3 条连线').waitFor()
    await ui.locator('.pending').waitFor({state:'detached'})
    await ui.locator('.branch').nth(1).waitFor()
    assert.equal(messages.filter(m=>m.method==='ui/message').length,before+1)
    const child=ui.locator('.paper.branch').last()
    assert.equal(await child.locator('.tiptap').innerText(),'零满足非负条件，代入方程也成立。')
    assert.equal(await parent.locator('[data-branch]').getAttribute('data-branch'),await child.getAttribute('data-id'))
    assert.equal(await parent.getAttribute('data-id'),parentId)
    await child.locator('header').evaluate(el=>new Promise((resolve,reject)=>{
      const end=Date.now()+3000
      const visible=()=>{
        const r=el.getBoundingClientRect(),v=document.getElementById('viewport').getBoundingClientRect()
        if(r.left>=v.left-1 && r.right<=v.right+1 && r.top<v.bottom && r.bottom>v.top)return resolve(true)
        if(Date.now()>end)return reject(Error('子节点未自动定位'))
        requestAnimationFrame(visible)
      }
      visible()
    }))
    await child.locator('#reject').click()
    await page.reload()
    await page.click('#reopen')
    await ui.getByText('4 个节点 · 3 条连线').waitFor()
    console.log('PASS sandbox click / IME guard / single send / nested anchor / reload')
    await page.click('#open')
    await ui.getByText('v0',{exact:true}).waitFor()
    assert.equal(await field.innerText(),original)
    await ask()
    await ui.locator('#accept').click()
    await ui.getByRole('button',{name:'保留原解答'}).click()
    await ui.getByText('已保留原解答').waitFor()
    assert.equal(await ui.locator('#answer .tiptap').innerText(),oldAnswer)
    assert.equal(await field.innerText(),original.replace('>','≥'))
    await ui.getByRole('button',{name:'重新生成解答'}).click()
    await ui.getByRole('button',{name:'采用新解答'}).click()
    await ui.getByText('v2',{exact:true}).waitFor()
    assert.equal(await ui.locator('#answer .tiptap').innerText(),updated)
    await page.click('#open')
    await ui.getByText('v0',{exact:true}).waitFor()
    await sendQuestion()
    await ui.locator('#answer .tiptap').fill('未保存的编辑')
    await page.waitForTimeout(2100)
    assert.equal(await ui.locator('#answer .tiptap').innerText(),'未保存的编辑')
    assert.ok(await ui.locator('#review').isHidden())
    await ui.locator('#discard').click()
    await ui.locator('#review').waitFor()
    await ui.locator('#reject').click()
    await ui.locator('#state').getByText(/^已拒绝/).waitFor()
    const sent = messages.filter(m=>m.method==='ui/message').length
    await page.evaluate(() => { window.rejectContext = true })
    await field.focus()
    await field.press('Control+End')
    for(let i=0;i<5;i++)await field.press('Shift+ArrowLeft')
    await ui.locator('#prompt').fill('改成 x ≥ 0 呢')
    await ui.locator('#ask').click()
    await ui.getByText(/宿主未接收画布上下文/).waitFor()
    assert.equal(messages.filter(m=>m.method==='ui/message').length,sent)
    await ui.locator('#retryReply').waitFor()
    await page.evaluate(()=>{window.rejectContext=false})
    await ui.locator('#retryReply').click()
    await ui.locator('#review').waitFor()
    assert.equal(messages.filter(m=>m.method==='ui/message').length,sent+1)
    assert.equal(await ui.locator('.paper').count(),4)
    await ui.locator('#reject').click()
    await ui.getByText(/^已拒绝 · 原题/).first().waitFor()
    // A matching late proposal must be read, not submitted twice.
    await page.evaluate(()=>{window.rejectContext=true})
    await field.focus()
    await field.press('Control+End')
    for(let i=0;i<5;i++)await field.press('Shift+ArrowLeft')
    await ui.locator('#prompt').fill('改成 x ≥ 0 呢')
    await ui.locator('#ask').click()
    await ui.locator('#retryReply').waitFor()
    await page.evaluate(async()=>{
      const {workspace,key}=initial._meta.board
      const {request,node,revision}=(await tool('get_workspace',{workspace,key}))._meta.board.branches.at(-1)
      await tool('stage_proposal',{workspace,request,node,revision,reply:'迟到的回答',replacement:'x ≥ 0'})
    })
    await ui.locator('#retryReply').click()
    await ui.locator('#review').waitFor()
    assert.equal(messages.filter(m=>m.method==='ui/message').length,sent+1)
    assert.ok(await ui.locator('#recovery').isHidden())
    console.log('PASS resend same branch / recover late result without duplicate send')
    await page.evaluate(()=>{
      window.savedInitial=initial
      initial={content:[]}
      frame.srcdoc=frame.srcdoc+'<!-- remount -->'
    })
    await ui.locator('#reloadBoard').waitFor({timeout:18000})
    await page.evaluate(()=>{initial=window.savedInitial})
    await ui.locator('#reloadBoard').click()
    await ui.locator('#review').waitFor()
    assert.ok(await ui.locator('#boot').isHidden())
    console.log('PASS delayed host payload / loading fallback / remount latest review')
    await page.click('#open')
    await ui.getByText('2 个节点 · 1 条连线').waitFor()
    await page.evaluate(()=>{window.rejectContext=false;window.dropReply=true})
    await field.focus()
    await field.press('Control+End')
    for(let i=0;i<5;i++)await field.press('Shift+ArrowLeft')
    await ui.locator('#prompt').fill('改成 x ≥ 0 呢')
    await ui.locator('#ask').click()
    await ui.locator('#retryReply').waitFor({timeout:35000})
    assert.equal(await field.innerText(),original)
    await page.evaluate(()=>{window.dropReply=false})
    await ui.locator('#retryReply').click()
    await ui.locator('#review').waitFor()
    await ui.getByText('3 个节点 · 2 条连线').waitFor()
    assert.equal(await field.innerText(),original)
    await page.reload()
    await page.check('#inline')
    await page.click('#open')
    await ui.getByText('2 个节点 · 1 条连线').waitFor()
    const access = () => page.evaluate(()=>JSON.parse(sessionStorage.getItem('gitbrain-demo')).workspace)
    const opened = await access()
    for (const count of [3,4]) {
      const remounted = page.waitForEvent('framenavigated',frame=>frame.parentFrame()===page.mainFrame())
      await sendQuestion()
      await remounted
      await ui.getByText(count+' 个节点 · '+(count-1)+' 条连线').waitFor()
      await ui.locator('#review').waitFor()
      await ui.locator('#accept:enabled').waitFor()
      assert.equal(await field.innerText(),original)
      assert.equal(await page.evaluate(()=>initial._meta.board.workspace),opened)
      if(count===3){
        await ui.locator('#reject').click()
        await ui.locator('#review').waitFor({state:'hidden'})
      }
    }
    await page.reload()
    await page.click('#reopen')
    await ui.getByText('4 个节点 · 3 条连线').waitFor()
    await ui.locator('#accept:enabled').waitFor()
    assert.equal(await access(),opened)
    console.log('PASS HTTP inline replacement twice / same workspace / reopen')
    console.log('PASS acknowledged message without reply / visible recovery / single new branch')
    console.log('PASS clean chat / async review / transient failure / reject / retry / accept / linked answer accept and reject / reopen / new workspace / protect draft / unsupported context')
  } catch (e) {
    console.log(await ui.locator('body').innerText())
    throw e
  }
} finally {
  await browser.close()
  server.close()
}
