import {chromium} from '@playwright/test'
import {listen} from './index.mjs'
import {once} from 'node:events'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const server=listen(0,':memory:')
await once(server,'listening')
const browser=await chromium.launch({channel:'msedge'})
try{
  const page=await browser.newPage({viewport:{width:1150,height:850}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(6000)
  // Keep clipboard tests inside the fixture, including the denied-permission path.
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(window.denyCopy)throw Error('denied')
      window.copied=text
    }}})
    document.execCommand=()=>false
  })
  await page.goto('http://127.0.0.1:'+server.address().port)
  const code='const total = (n) => n * (n + 1) / 2;\nconsole.log(total(20));'
  const question='请计算前 20 项的和。'
  const answer=['## 等差数列求和','先把首尾两项配成一对。','### 推导过程',
    '$$S=1+2+3+4+5+6+7+8+9+10+11+12+13+14+15+16+17+18+19+20=210$$',
    '## 代码验证','```js\n'+code+'\n```','## 延伸阅读',
    ...Array.from({length:20},(_,i)=>'第 '+(i+1)+' 组。每组第一项与最后一项相加。')].join('\n\n')
  await page.evaluate(async args=>{
    initial=await tool('open_workspace',args)
    await mount()
    frame.classList.add('full')
  },{title:'求和笔记',question,answer})
  const ui=page.frameLocator('iframe')
  const node=ui.locator('[data-id="answer"]')
  const field=ui.locator('#answer')
  const expand=node.locator('.read-more')
  await expand.waitFor()
  await field.locator('.hljs-keyword').waitFor()
  const eq=field.locator('.math-block')
  await eq.locator('.katex').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(450)
  assert.ok(await eq.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
  await page.screenshot({path:join(import.meta.dirname,'dist','reading.png')})
  await expand.click()
  await node.getByText('收起长文',{exact:true}).waitFor()
  const fold=field.getByRole('button',{name:'收起章节 等差数列求和'})
  await fold.click()
  await eq.waitFor({state:'hidden'})
  assert.ok(await field.locator('h3').isVisible())
  assert.ok(await field.locator('pre').isVisible())
  await field.getByRole('button',{name:'展开章节 等差数列求和'}).click()
  await eq.waitFor()
  const copy=field.getByRole('button',{name:'复制代码'})
  await copy.click()
  assert.equal(await copy.evaluate(()=>window.copied),code)
  await copy.evaluate(()=>{window.denyCopy=true})
  await copy.click()
  assert.equal(await field.locator('.copy-source').evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),code)
  assert.ok(await ui.locator('#composer').isHidden())
  await ui.locator('#toggle').click()
  assert.equal(await ui.locator('#answer-source').inputValue(),answer)
  await ui.locator('#toggle').click()
  await ui.locator('#save').click()
  await ui.getByText('没有更改',{exact:true}).waitFor()
  await page.evaluate(async()=>{
    const {workspace,key}=initial._meta.board
    const {branches}= (await tool('begin_branch',{workspace,key,revision:0,node:'question',start:0,quote:initial._meta.board.question,prompt:'改成 80 项'}))._meta.board
    await tool('stage_proposal',{workspace,node:'question',revision:0,request:branches[0].request,reply:'前 80 项的和为 3240。',replacement:'请计算前 80 项的和。'})
  })
  await ui.locator('#refresh').click()
  await ui.locator('#review .added').waitFor()
  assert.equal(await ui.locator('#review .removed').textContent(),'2')
  assert.equal(await ui.locator('#review .added').textContent(),'8')
  assert.equal(await ui.locator('#question .tiptap').innerText(),question)
  assert.deepEqual(errors,[])
  console.log('PASS wrap / syntax / copy and fallback / outline / long article / unchanged source / fine-grained review')
}finally{
  await browser.close()
  server.close()
}
