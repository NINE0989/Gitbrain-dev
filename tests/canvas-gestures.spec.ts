import {test,expect,type Page,type Locator} from '@playwright/test'

async function branch(page:Page,paragraph:Locator) {
  const box=await paragraph.evaluate(el=>{
    const range=document.createRange()
    range.selectNodeContents(el)
    return range.getClientRects()[0]!.toJSON()
  })
  await page.mouse.move(box.left+1,box.top+box.height/2)
  await page.mouse.down()
  await page.mouse.move(box.right-1,box.top+box.height/2,{steps:8})
  await page.mouse.up()
  await page.getByLabel('指令').press('Enter')
  await page.getByRole('button',{name:'展开为节点'}).click()
}
async function rect(el:Locator) {return (await el.boundingBox())!}
async function drag(page:Page,el:Locator,x:number,y:number) {
  const before=await rect(el)
  await page.mouse.move(before.x+2,before.y+2)
  await page.mouse.down()
  await page.mouse.move(before.x+2+x,before.y+2+y,{steps:10})
}
test.use({viewport:{width:1440,height:950},reducedMotion:'reduce'})
test('hover links the exact quote and dragging a single root leaves both branches in place',async({page})=>{
  await page.route('**/api/assist',r=>r.fulfill({json:{answer:'示例回答。'}}))
  await page.goto('/#demo')
  const root=page.locator('.paper.root'),children=page.locator('.paper.child')
  for (const i of [0,1]) {
    await root.getByTitle('居中阅读').click()
    await branch(page,root.locator('h2').nth(i))
    await expect(children.nth(i).locator('main')).toBeVisible()
  }
  await page.getByTitle('适应全部节点').click()
  const marks=root.locator('.branch-mark')
  await children.first().locator('.handle').hover()
  await expect(marks.first()).toHaveCSS('color','rgb(34, 79, 198)')
  await marks.nth(1).hover()
  await expect(children.nth(1)).toHaveAttribute('data-linked','true')
  await expect(page.locator('.links path').nth(1)).toHaveCSS('stroke','rgb(49, 93, 223)')
  const start=await rect(root)
  const first=await rect(children.first()),second=await rect(children.last())
  await drag(page,root.locator('.handle'),-18,35)
  expect((await rect(children.first())).y).toBeCloseTo(first.y,0)
  await page.mouse.up()
  await expect.poll(async()=>Math.round((await rect(root)).y-start.y)).toBe(35)
  expect((await rect(children.first())).y).toBeCloseTo(first.y,0)
  expect((await rect(children.last())).y).toBeCloseTo(second.y,0)
  await root.getByTitle('收起节点').click()
  await children.first().getByTitle('定位父节点').click()
  await expect(marks.first()).toBeInViewport()
})

test('Shift selection and marquee move the same pair and pass them to comparison and convergence',async({page})=>{
  await page.route('**/api/assist',r=>r.fulfill({json:{answer:'另一个角度。'}}))
  await page.goto('/#demo')
  const root=page.locator('.paper.root'),child=page.locator('.paper.child')
  await branch(page,root.locator('h2').first())
  await expect(child.locator('main')).toBeVisible()
  await page.getByTitle('适应全部节点').click()
  const toolbar=page.getByRole('toolbar',{name:'多选工具栏'})
  for(const el of [root,child]) await el.locator('.handle').click({modifiers:['Shift']})
  await expect(toolbar).toContainText('已选 2 项')
  const before=await Promise.all([rect(root),rect(child)])
  await drag(page,child.locator('.handle'),-12,20)
  await page.mouse.up()
  for (const [i,el] of [root,child].entries()) {
    const end=await rect(el)
    expect(end.x-before[i]!.x).toBeCloseTo(-12,0)
    expect(end.y-before[i]!.y).toBeCloseTo(20,0)
  }
  await toolbar.getByText('比较').click()
  await expect(page.locator('.compare-column')).toHaveCount(2)
  await page.getByRole('button',{name:'关闭',exact:true}).click()
  await page.keyboard.press('Escape')
  await expect(toolbar).toHaveCount(0)
  const a=await rect(root),b=await rect(child)
  await page.mouse.move(a.x-6,a.y-6)
  await page.mouse.down()
  await page.mouse.move(b.x+30,b.y+50,{steps:10})
  await expect(page.locator('.node-marquee')).toBeVisible()
  await page.mouse.up()
  await expect(toolbar).toContainText('已选 2 项')
  await toolbar.getByText('收束').click()
  await expect(page.locator('.pick-bar')).toContainText('已选 2 个节点')
})

test('V4 quote is highlighted without a line under the text at both zoom levels',async({page})=>{
  await page.route('**/api/assist',r=>r.fulfill({json:{answer:'示例回答。'}}))
  await page.goto('/#demo')
  const root=page.locator('.paper.root')
  await branch(page,root.locator('p').first())
  const edge=page.locator('.links path'),mark=root.locator('.branch-mark').first()
  // A horizontal SVG path has zero bounding-box height even with a visible stroke.
  await expect.poll(()=>edge.evaluate(el=>(el as SVGPathElement).getTotalLength())).toBeGreaterThan(0)
  await expect(edge).toHaveCSS('stroke-width','2px')
  await expect(root.locator('.quote-leads')).toHaveCount(0)
  for (const action of ['适应全部节点','居中阅读']) {
    await (action==='居中阅读'?root:page).getByTitle(action).click()
    await mark.hover()
    await expect(mark).toHaveCSS('background-image',/220, 230, 255/)
    await expect(mark).toHaveCSS('box-shadow','none')
    await expect(mark).toHaveCSS('text-decoration-line','none')
    await expect.poll(()=>edge.evaluate(el=>{
      const path=el as SVGPathElement
      const mark=document.querySelector('.branch-mark')!.getClientRects()[0]!
      const parent=document.querySelector('.paper.root')!.getBoundingClientRect()
      const start=path.getPointAtLength(0).matrixTransform(path.getScreenCTM()!)
      return Math.max(Math.abs(parent.right-start.x),Math.abs(start.y-mark.top-mark.height/2))
    })).toBeLessThan(1)
  }
})

test.describe('live gestures',()=>{
  test.use({reducedMotion:'no-preference'})
  test('collision yields before release, then reverses when the pointer moves back',async({page})=>{
    await page.route('**/api/assist',r=>r.fulfill({json:{answer:'示例回答。'}}))
    await page.goto('/#demo')
    const root=page.locator('.paper.root'),child=page.locator('.paper.child')
    await branch(page,root.locator('h2').first())
    await expect(child.locator('main')).toBeVisible()
    await page.getByTitle('适应全部节点').click()
    await expect.poll(()=>child.evaluate(el=>el.style.transform)).toBe('')
    const a=await rect(root),b=await rect(child),handle=await rect(root.locator('.handle'))
    const amount=b.x-a.x-a.width+Math.min(55,b.width/4)
    await page.mouse.move(handle.x+2,handle.y+2)
    await page.mouse.down()
    await page.mouse.move(handle.x+2+amount,handle.y+2)
    const shifted=await rect(child)
    expect(shifted.x).toBeCloseTo(b.x,0)
    expect(shifted.y).toBeGreaterThan(a.y+a.height)
    await page.mouse.move(handle.x+2,handle.y+2)
    expect((await rect(child)).y).toBeCloseTo(b.y,0)
    await page.mouse.up()
    expect(await child.evaluate(el=>getComputedStyle(el).isolation)).toBe('isolate')
  })
})

test('an inactive composer stays behind the paper crossing it',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.route('**/api/assist',r=>r.fulfill({json:{answer:'示例回答。'}}))
  await page.goto('/#demo')
  const root=page.locator('.paper.root'),child=page.locator('.paper.child')
  await branch(page,root.locator('h2').first())
  await expect(child.locator('main')).toBeVisible()
  await page.getByTitle('适应全部节点').click()
  await expect.poll(()=>child.evaluate(el=>el.style.transform)).toBe('')
  const grip=await rect(child.locator('.handle')),front=await rect(child),dock=await rect(root.locator('.dock'))
  const x=grip.x+3,y=grip.y+3
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+5,y)
  await expect(child).toHaveAttribute('data-moving','true')
  // Sample the actual intersection synchronously, before either card can settle.
  await page.evaluate(()=>{
    window.addEventListener('pointermove',()=>{
      const f=document.querySelector('.paper.child')!,b=document.querySelector('.paper.root .dock')!
      const a=f.getBoundingClientRect(),r=b.getBoundingClientRect()
      const left=Math.max(a.left,r.left),right=Math.min(a.right,r.right)
      const top=Math.max(a.top,r.top),bottom=Math.min(a.bottom,r.bottom)
      const hit=document.elementFromPoint((left+right)/2,(top+bottom)/2)
      if (right>left && bottom>top && hit?.closest('.paper')===f) performance.mark('front-paper-hit')
    },{once:true})
  })
  await page.mouse.move(x+dock.x+dock.width*.45-front.x,y+dock.y-front.y-front.height*.25)
  expect(await page.evaluate(()=>performance.getEntriesByName('front-paper-hit').length)).toBe(1)
  await page.mouse.up()
})
