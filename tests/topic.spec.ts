import { arrange } from '../packages/runtime/src/relevance.ts'
import { test, expect } from '@playwright/test'

test('continuation ignores IME confirmation and repeated Enter while ordinary Enter sends once',async({page})=>{
  const sent:string[]=[]
  await page.route('**/api/assist',route=>{
    sent.push(route.request().postDataJSON().instruction)
    return route.fulfill({contentType:'application/x-ndjson',body:'{"delta":"写入成功"}\n{"done":true}\n'})
  })
  await page.goto('/#demo')
  const field=page.getByLabel('继续话题')
  await field.fill('补充计算过程')
  for(const modifier of [{keyCode:229},{isComposing:true},{repeat:true}]){
    await field.dispatchEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true,...modifier})
    await expect(field).toHaveValue('补充计算过程')
  }
  await field.press('Enter')
  await expect(page.getByLabel('文稿正文')).toContainText('写入成功')
  expect(sent).toEqual(['补充计算过程'])
})

test('open a topic, write Markdown, continue after reading, and reopen without replay', async ({ page }) => {
  const sent: {action:string;query:{passages:{text:string}[]}}[] = []
  await page.route('**/api/assist',route=>{
    sent.push(route.request().postDataJSON())
    const delta = sent.length===1 ? '## 方案\n\n- 先做 **Web**' : '验证条件'
    return route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({delta})+'\n{"done":true}\n'})
  })
  await page.goto('/')
  const field=page.getByLabel('开启话题')
  await expect(field).toBeFocused()
  await field.fill('起草一份 PRD')
  await field.press('Shift+Enter')
  await page.keyboard.insertText('仅考虑首期')
  expect(sent).toHaveLength(0)
  await field.press('Enter')
  const body=page.getByLabel('文稿正文')
  await expect(body.locator('h2')).toHaveText('方案')
  await expect(body.locator('li strong')).toHaveText('Web')
  await page.getByLabel('Markdown 源码').click()
  const md=page.getByLabel('Markdown 正文')
  await expect(md).toHaveValue(/## 方案/)
  await md.fill('## 目标\n\n先做 **插件**')
  await page.getByLabel('Markdown 源码').click()
  await expect(body.locator('strong')).toHaveText('插件')
  const next=page.getByLabel('继续话题')
  await next.fill('给出验收条件')
  await next.press('Enter')
  await expect(body).toContainText('验证条件')
  await expect(body.locator('strong')).toHaveText('插件')
  expect(sent[0]).toMatchObject({action:'start',context:[]})
  expect(sent[1]?.action).toBe('continue')
  expect(sent[1]?.query.passages.map(c=>c.text)).toContain('先做 插件')
  expect(JSON.stringify(sent[1])).not.toContain('Web')
  await page.getByRole('button',{name:'保存',exact:true}).click()
  await expect(page.getByLabel('版本历史')).toContainText('v2')
  await page.reload()
  await expect(body).toContainText('验证条件')
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await page.getByTitle('返回首页').click()
  await field.fill('一个独立问题')
  await field.press('Enter')
  await expect(body).toContainText('验证条件')
  await expect(body).not.toContainText('插件')
  expect(sent[2]).toMatchObject({action:'start',context:[]})
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await page.getByTitle('返回首页').click()
  await page.getByText('保留草稿离开').click()
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await page.getByText('起草一份 PRD').click()
  await expect(body).toContainText('验证条件')
  expect(sent).toHaveLength(3)
})

for (const change of ['正文','方向']) test('in-flight generation yields to '+change+' even if provider ignores abort',async({page})=>{
  await page.addInitScript(()=>{
    const original=window.fetch
    let count=0
    window.fetch=async (url,options)=>{
      if (url!=='/api/assist' || options?.method!=='POST') return original(url,options)
      if (++count>1) return new Response('{"delta":"新方向"}\n{"done":true}\n')
      return new Response(new ReadableStream({
        start(c){
          const write=(s:string)=>c.enqueue(new TextEncoder().encode(s))
          write('{"delta":"已写入"}\n')
          window.addEventListener('late',()=>{
            write('{"delta":"旧响应"}\n{"done":true}\n')
            c.close()
          },{once:true})
        }
      }))
    }
  })
  await page.goto('/')
  await page.getByLabel('开启话题').fill('写一份计划')
  await page.getByLabel('开启话题').press('Enter')
  const body=page.getByLabel('文稿正文')
  await expect(body).toContainText('已写入')
  await expect(page.getByLabel('停止写入')).toBeVisible()
  await expect(page.locator('.progress-label')).toContainText('正在写入正文')
  await expect(page.locator('.skeleton')).toHaveCount(0)
  if (change==='正文') {
    await body.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText('手动修改')
  } else {
    await page.getByLabel('继续话题').fill('换个方向')
    await page.getByLabel('继续话题').press('Enter')
    await expect(body).toContainText('新方向')
  }
  await expect(page.getByLabel('停止写入')).toHaveCount(0)
  await expect(page.locator('.progress')).toHaveCount(0)
  await page.evaluate(()=>window.dispatchEvent(new Event('late')))
  await expect(body).toContainText('已写入')
  await expect(body).toContainText(change==='正文'?'手动修改':'新方向')
  await expect(body).not.toContainText('旧响应')
})

test('multi-paragraph selection includes both boundaries without duplicating selected text',async({page})=>{
  const sent:string[]=[]
  await page.route('**/api/assist',route=>{
    const data=route.request().postDataJSON()
    sent.push(JSON.stringify(arrange({...data.query,question:data.instruction})))
    return route.fulfill({json:{answer:'收到'}})
  })
  await page.goto('/#demo')
  const body=page.getByLabel('文稿正文')
  const start=await body.locator('h2').first().boundingBox()
  const end=await body.locator('p').first().boundingBox()
  await page.mouse.move(start!.x+23,start!.y+13)
  await page.mouse.down()
  await page.mouse.move(end!.x+146,end!.y+15,{steps:12})
  await page.mouse.up()
  await expect(page.locator('.assist blockquote')).toContainText('整理一份')
  await page.keyboard.press('Enter')
  await expect.poll(()=>sent.length).toBe(1)
  expect(sent[0]).toContain('选区前文')
  expect(sent[0]).toContain('选区后文')
  expect(sent[0]).not.toContain('整理一份')
})

test('stream error leaves editable partial text and an explicit retry',async({page})=>{
  await page.route('**/api/assist',route=>route.fulfill({
    contentType:'application/x-ndjson',body:'{"delta":"已经收到"}\n{"error":"回答中断"}\n'
  }))
  await page.goto('/')
  await page.getByLabel('开启话题').fill('第一次提问')
  await page.getByLabel('开启话题').press('Enter')
  await expect(page.getByRole('alert')).toContainText('回答中断')
  await expect(page.getByLabel('继续话题')).toHaveValue('第一次提问')
  await expect(page.getByLabel('文稿正文')).toContainText('已经收到')
  await expect(page.getByLabel('文稿正文')).toBeEditable()
})

test('empty prompt uses a separate leading caret, no launch buttons, and respects IME', async ({page})=>{
  await page.setViewportSize({width:360,height:720})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  const field=page.getByLabel('开启话题')
  await expect(field).toBeFocused()
  await expect(page.getByRole('button',{name:/开启话题|直接写作/})).toHaveCount(0)
  await expect(field).toHaveCSS('caret-color','rgba(0, 0, 0, 0)')
  await expect(page.locator('.prompt-hint')).toBeVisible()
  await field.press('Enter')
  await field.fill('自回归模型')
  await expect(page.locator('.prompt-hint')).toHaveCount(0)
  await expect(field).not.toHaveCSS('caret-color','rgba(0, 0, 0, 0)')
  await field.dispatchEvent('keydown',{key:'Enter',isComposing:true})
  await expect(field).toHaveValue('自回归模型')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('waiting state gives way to a named error and explicit retry',async({page})=>{
  let count=0
  let release!:()=>void
  const blocked=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/api/assist', async route=>{
    expect(route.request().postDataJSON()).toMatchObject({action:'start',instruction:'写作测试',context:[]})
    if (++count===1) {
      await blocked
      return route.fulfill({status:502,json:{error:'连接模型服务超时，请检查网络和代理后重试。'}})
    }
    return route.fulfill({contentType:'application/x-ndjson',body:'{"delta":"重试成功"}\n{"done":true}\n'})
  })
  await page.goto('/')
  const field=page.getByLabel('开启话题')
  await field.fill('写作测试')
  await field.press('Enter')
  try {
    await expect(page.locator('.progress-label')).toHaveText('正在等待回答')
    await expect(page.locator('.skeleton span')).toHaveCount(3)
    await expect(page.locator('.skeleton')).toBeInViewport()
  } finally { release() }
  await expect(page.getByRole('alert')).toContainText('超时')
  await expect(page.locator('.progress')).toHaveCount(0)
  await expect(page.getByLabel('继续话题')).toHaveValue('写作测试')
  await page.getByRole('button',{name:'重试'}).click()
  await expect(page.getByLabel('文稿正文')).toContainText('重试成功')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(count).toBe(2)
})
