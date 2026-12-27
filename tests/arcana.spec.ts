import {expect,test} from '@playwright/test'

test.use({viewport:{width:1440,height:940},reducedMotion:'reduce'})

test('the example is opt-in, loads both plates and preserves restored nodes on repeat visits',async({page})=>{
  await page.goto('/#demo')
  await expect(page.locator('.paper.root .prose')).toBeVisible()
  expect(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('preview:arcana:')))).toBe(false)
  await page.goto('/arcana.html')
  await expect(page.locator('.paper')).toHaveCount(6)
  await expect(page.locator('.links [data-fallback=false]')).toHaveCount(4)
  await expect(page.locator('.links [data-fallback=true]')).toHaveCount(1)
  await expect.poll(()=>page.locator('.doc-image img').evaluateAll(images=>
    images.filter(img=>img instanceof HTMLImageElement && img.naturalWidth>0).length)).toBe(2)
  await page.getByTitle('已删除节点').click()
  await page.getByRole('button',{name:'恢复',exact:true}).click()
  await expect(page.locator('.paper')).toHaveCount(7)
  await page.goto('/arcana.html')
  await expect(page.locator('.paper')).toHaveCount(7)
})

test('two excerpts and a judgment can be reviewed and saved as a node without a model',async({page})=>{
  const calls:string[]=[]
  page.on('request',r=>{if (r.url().includes('/api/assist')) calls.push(r.url())})
  await page.goto('/arcana.html?view=compare')
  const columns=page.locator('.compare-column')
  await expect(columns).toHaveCount(2)
  await expect(page.locator('.compare-columns')).toHaveCSS('display','flex')
  for(const column of await columns.all()) await column.getByText('摘取全文').click()
  await page.getByLabel('我的判断').fill('先看水的去向，再讨论调和与转化。')
  await page.getByRole('button',{name:'预览写入'}).click()
  await page.getByLabel('新节点标题').fill('两种解释')
  await page.getByRole('button',{name:'接受并新建'}).click()
  await expect(page.locator('.paper.current .source-badge')).toHaveText('来源 2')
  await page.reload()
  await expect(page.locator('.paper')).toHaveCount(7)
  await expect(page.locator('.paper').filter({hasText:'先看水的去向'}).locator('.source-badge')).toHaveText('来源 2')
  expect(calls).toEqual([])
})

test('paragraph sources return to focus mode and distinguish references from pending edits',async({page})=>{
  await page.goto('/arcana.html?view=sources')
  const original=page.getByRole('button',{name:'查看原文'})
  await expect(original).toHaveCount(2)
  await original.first().click()
  await page.getByRole('button',{name:'返回原段'}).click()
  await expect(page.locator('.solo .source-badge')).toHaveText(['来源 2','来源 2','参考材料','待核对'])
  await page.locator('.solo .source-badge').last().click()
  await expect(page.locator('.trace-panel')).toContainText('这段文字已修改')
})
