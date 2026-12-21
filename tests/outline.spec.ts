import { test, expect, type Page, type Locator, type Route } from '@playwright/test'

async function select(page:Page,node:Locator) {
  const rect=await node.evaluate(el=>{
    const range=document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().toJSON()
  })
  await page.mouse.move(rect.left+1,rect.top+rect.height/2)
  await page.mouse.down()
  await page.mouse.move(rect.right-1,rect.top+rect.height/2,{steps:10})
  await page.mouse.up()
  await expect(page.locator('.assist')).toBeVisible()
}
async function source(page:Page,text:string) {
  await page.getByLabel('Markdown 源码').click()
  await page.getByLabel('Markdown 正文').fill(text)
  await page.getByLabel('Markdown 源码').click()
}

test('multiple background selections settle independently without reopening the popover',async({page})=>{
  const requests:Route[]=[]
  await page.route('**/api/assist',route=>{ requests.push(route) })
  await page.goto('/#demo')
  const headings=page.locator('.prose h2')
  for (let i=0;i<2;i++) {
    await select(page,headings.nth(i))
    await page.getByLabel('指令').fill('问题'+i)
    await page.getByLabel('指令').press('Enter')
    await expect.poll(()=>requests.length).toBe(i+1)
    await page.mouse.click(30,200)
    await expect(page.locator('.assist')).toHaveCount(0)
    await expect(page.locator('.branch-pending')).toHaveCount(i+1)
  }
  await headings.first().locator('.branch-mark').click()
  await expect(page.locator('.assist .waiting')).toBeVisible()
  await expect(page.getByLabel('指令')).toHaveValue('问题0')
  await page.mouse.click(30,200)
  for (const i of [1,0]) {
    await requests[i]!.fulfill({json:{answer:'回答'+i}})
    await expect(headings.nth(i).locator('.branch-pending')).toHaveCount(0)
    await expect(page.locator('.assist')).toHaveCount(0)
  }
  await page.reload()
  for (let i=0;i<2;i++) {
    await headings.nth(i).locator('.branch-mark').click()
    await expect(page.getByLabel('选区答复')).toHaveText('回答'+i)
    await page.mouse.click(30,200)
  }
  expect(requests).toHaveLength(2)
})

test('folding leaves headings navigable, respects subtrees and keeps the saved document intact',async({page})=>{
  await page.goto('/#demo')
  const original='概述\n\n## 估计方法\n\n第一段\n\n### 参数估计\n\n第二段\n\n#### 极大似然\n\n第三段\n\n## 预测\n\n第四段'
  await source(page,original)
  await page.getByRole('button',{name:'保存',exact:true}).click()
  await page.getByTitle('收起章节 估计方法').click()
  await expect(page.getByText('第三段')).toBeHidden()
  await expect(page.getByText('第四段')).toBeVisible()
  await expect(page.getByText('极大似然',{exact:true})).toBeVisible()
  await page.getByTitle('收起节点').click()
  await expect(page.locator('.prose p:visible')).toHaveCount(0)
  await expect(page.locator('.prose :is(h2,h3,h4):visible')).toHaveCount(4)
  const headingOffsets=await page.locator('.prose :is(h2,h3,h4)').evaluateAll(items=>items.map(el=>el.getBoundingClientRect().left))
  expect(headingOffsets[1]!).toBeGreaterThan(headingOffsets[0]!)
  expect(headingOffsets[2]!).toBeGreaterThan(headingOffsets[1]!)
  await page.mouse.move(30,200)
  await expect(page.locator('.toast')).toHaveCount(0)
  await page.screenshot({path:test.info().outputPath('outline.png'),animations:'disabled'})
  await page.getByTitle('展开章节 参数估计').click()
  await expect(page.getByText('第二段')).toBeVisible()
  await expect(page.getByText('第三段')).toBeVisible()
  await expect(page.getByText('第一段')).toBeHidden()
  await expect(page.getByText('第四段')).toBeHidden()
  await expect(page.getByRole('button',{name:'保存',exact:true})).toBeDisabled()
  await page.reload()
  await expect(page.getByText('第二段')).toBeVisible()
  await expect(page.getByText('第四段')).toBeHidden()
  await page.getByTitle('收起节点').click()
  await page.getByTitle('展开节点').click()
  await expect(page.locator('.prose p:visible')).toHaveCount(5)
  await page.getByLabel('Markdown 源码').click()
  await expect(page.getByLabel('Markdown 正文')).toHaveValue(original)
})

test('edges follow the source line, node deletion and recovery preserve drafts and anchors',async({page})=>{
  await page.route('**/api/assist',route=>route.fulfill({json:{answer:'内容'}}))
  await page.goto('/#demo')
  const root=page.locator('.paper.root')
  const child=page.locator('.paper.child')
  for (const i of [0,1]) {
    await root.getByTitle('居中阅读').click()
    await select(page,root.locator('h2').nth(i))
    await page.getByLabel('指令').press('Enter')
    await page.getByRole('button',{name:'展开为节点'}).click()
    await expect(child.nth(i).locator('main')).toBeVisible()
  }
  await page.getByTitle('适应全部节点').click()
  async function distance(i:number) {
    const point=(await page.locator('.links g').nth(i).locator('circle').first().boundingBox())!
    const mark=(await root.locator('.branch-mark').nth(i).boundingBox())!
    return Math.abs(point.y+point.height/2-mark.y-mark.height/2)
  }
  for (const i of [0,1]) await expect.poll(()=>distance(i)).toBeLessThan(2)
  await page.screenshot({path:test.info().outputPath('lines.png'),animations:'disabled'})
  await root.getByTitle('收起章节 用户需求').click()
  await expect.poll(()=>distance(1)).toBeLessThan(2)
  await child.first().getByLabel('文稿标题').fill('找回我的草稿')
  await child.first().getByTitle('删除节点').click()
  await page.getByRole('button',{name:'确认删除'}).click()
  await expect(child).toHaveCount(1)
  await page.reload()
  await expect(child).toHaveCount(1)
  await expect(root.locator('.branch-mark')).toHaveCount(2)
  await page.getByTitle('已删除节点').click()
  await page.getByRole('button',{name:'恢复',exact:true}).click()
  await expect(child.first().getByLabel('文稿标题')).toHaveValue('找回我的草稿')
  await expect(page.locator('.links path')).toHaveCount(2)
})

test('the last node can be restored after deleting and reloading',async({page})=>{
  await page.goto('/#demo')
  await page.getByTitle('删除节点').click()
  await page.getByText('取消',{exact:true}).click()
  await expect(page.locator('.paper')).toHaveCount(1)
  await page.getByTitle('删除节点').click()
  await page.getByText('确认删除').click()
  await expect(page.locator('.paper')).toHaveCount(0)
  await page.reload()
  await page.getByText('恢复节点').click()
  await page.getByRole('button',{name:'恢复',exact:true}).click()
  await expect(page.getByLabel('文稿标题')).toHaveValue('GitBrain 产品方案')
})

test('promoting a late selection keeps the new node and original line in sight',async({page})=>{
  await page.route('**/api/assist',route=>route.fulfill({json:{answer:'验证回答'}}))
  await page.goto('/#demo')
  await source(page,'前面的内容。\n\n'.repeat(50)+'## 结论\n\n最后一段')
  const root=page.locator('.paper.root')
  await page.mouse.move(400,350)
  const heading=root.locator('h2')
  const offset=(await heading.boundingBox())!.y
  await page.mouse.wheel(0,Math.round(offset-290))
  await expect(heading).toBeInViewport()
  await select(page,heading)
  await page.getByLabel('指令').press('Enter')
  await page.getByRole('button',{name:'展开为节点'}).click()
  await expect(page.locator('.paper.child .prose')).toBeInViewport()
  await expect(root.locator('.branch-mark')).toBeInViewport()
})

test('folding the entire node preserves the title and all heading sizes',async({page})=>{
  await page.goto('/#demo')
  await source(page,Array.from({length:6},(_,i)=>'#'.repeat(i+1)+' 标题 '+(i+1)+'\n\n正文').join('\n\n'))
  const sizes=()=>page.locator('.paper input.title, .prose :is(h1,h2,h3,h4,h5,h6)').evaluateAll(rows=>
    rows.map(el=>getComputedStyle(el).fontSize))
  const expanded=await sizes()
  expect(expanded).toHaveLength(7)
  await page.getByTitle('收起节点').click()
  await expect(page.locator('.prose p:visible')).toHaveCount(0)
  expect(await sizes()).toEqual(expanded)
  await page.getByTitle('展开节点').click()
  expect(await sizes()).toEqual(expanded)
})
