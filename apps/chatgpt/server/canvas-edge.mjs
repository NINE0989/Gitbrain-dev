import { chromium } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { preview } from './local-view.mjs'
import { createStore } from './workspace.mjs'

const dir=mkdtempSync(join(tmpdir(),'gb-canvas-'))
const file=join(dir,'test.sqlite')
const store=createStore(file,'local','canvas')
const question='## 函数研究\n\n先找零点，再看极值。\n\n最后画出图像。'
const initial=store.run('open_workspace',{title:'多节点画布',question,answer:'研究 $y=x^2-4$ 的性质。'})
const read=()=>store.run('get_workspace',initial)
function fork(node,body,quote,reply,card) {
  const start=body.indexOf(quote)
  const b=store.run('begin_branch',{...initial,node,card,start,quote,prompt:'讨论'+quote}).branches.at(-1)
  const args={workspace:initial.workspace,node,revision:0,request:b.request}
  store.run('stage_proposal',{...args,reply,replacement:quote})
  store.run('fork_node',{...initial,request:b.request})
  store.run('decide_proposal',{...initial,...args,accept:false})
  return b.request
}
const lower=fork('question',question,'图像','抛物线开口向上。')
const upper=fork('question',question,'零点','零点为 2 和 −2。')
const child=fork('answer',read().cards[upper].body,'零点','令函数值等于零。',upper)
const server=preview(file,'canvas',initial.title)
await once(server,'listening')
const browser=await chromium.launch({channel:'msedge'})
try {
  const page=await browser.newPage({viewport:{width:1450,height:1080}})
  page.setDefaultTimeout(6000)
  const paper=id=>page.locator('[data-id="'+id+'"]')
  const edge=id=>page.locator('[data-child="'+id+'"]')
  const box=id=>paper(id).boundingBox()
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))))
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.getByText('5 个节点 · 4 条连线').waitFor()
  await settle()
  const check=async()=>{
    const a=await box(upper),b=await box(lower),c=await box(child)
    assert.ok(a.y+a.height+38<=b.y)
    assert.ok(c.x>a.x+a.width)
    assert.equal(await edge(upper).getAttribute('data-fallback'),'false')
    const mark=await page.locator('[data-branch="'+upper+'"]').boundingBox()
    const dot=await edge(upper).locator('circle').first().boundingBox()
    assert.ok(Math.abs(mark.y+mark.height/2-dot.y-dot.height/2)<2)
  }
  await check()
  await page.screenshot({path:join(import.meta.dirname,'dist','canvas-test.png')})
  const y=(await box(lower)).y
  await paper(upper).locator('.tiptap').fill('零点为 2 和 −2。'+'补充解释。'.repeat(36))
  await settle()
  assert.ok((await box(lower)).y>y+60)
  await page.click('#save')
  await page.getByText('v1',{exact:true}).waitFor()
  await check()
  assert.equal(read().answer,initial.answer)
  await paper('question').locator('.fold').click()
  await page.getByText('布局已保存').waitFor()
  assert.equal(await edge(upper).getAttribute('data-fallback'),'true')
  await paper('question').locator('.fold').click()
  await page.locator('[data-child="'+upper+'"][data-fallback="false"]').waitFor()
  const drag=async(locator,dx,dy)=>{
    const rect=await locator.boundingBox()
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:5})
    await page.mouse.up()
    await page.waitForFunction(()=>!document.querySelector('#save').disabled)
  }
  await drag(paper(upper).locator('.resizer'),-60,0)
  assert.equal(read().layout[upper].width,330)
  await drag(paper(lower).locator('header strong'),45,20)
  assert.ok(read().layout[lower].position)
  await paper(upper).locator('.fold').click()
  await paper(upper).getByText('展开',{exact:true}).waitFor()
  await page.reload()
  await page.getByText('5 个节点 · 4 条连线').waitFor()
  await paper(upper).getByText('展开',{exact:true}).waitFor()
  assert.equal((await box(upper)).width,330)
  assert.ok(await paper(lower).locator('.reset').isVisible())
  await paper(lower).locator('.reset').click()
  await paper(lower).locator('.reset').waitFor({state:'hidden'})
  assert.equal(read().revision,1)
  await page.click('#overview')
  await page.getByText('返回正文',{exact:true}).waitFor()
  assert.ok(await paper('answer').locator('.body').isHidden())
  await page.click('#overview')
  assert.ok(await paper('answer').locator('.body').isVisible())
  await page.click('#find')
  await page.fill('#search','抛物线开口向上')
  assert.equal(await page.locator('#list button').count(),1)
  await page.click('#list button')
  assert.equal(await edge(lower).getAttribute('data-active'),'true')
  await page.click('#auto')
  await page.getByText('布局已保存').waitFor()
  assert.equal(read().layout[upper].width,330)
  await page.click('#fit')
  assert.equal(await page.locator('#lines path').count(),4)
  console.log('PASS 5 nodes / 4 links / reverse order / reflow / fold / resize / drag / reload / reset')
} finally {
  await browser.close()
  server.close()
  await once(server,'close')
  store.close()
  rmSync(dir,{recursive:true,maxRetries:3})
}
