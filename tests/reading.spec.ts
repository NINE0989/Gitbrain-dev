import {test,expect,type Page,type Locator} from '@playwright/test'

async function setText(page:Page,text:string) {
  await page.getByLabel('Markdown 源码').click()
  await page.getByLabel('Markdown 正文').fill(text)
  await page.getByLabel('Markdown 源码').click()
}

async function sweep(page:Page,start:Locator,end:Locator,reverse=false) {
  const a=(await start.boundingBox())!, b=(await end.boundingBox())!
  await page.mouse.move(a.x+a.width*(reverse ? .85 : .15),a.y+a.height/2)
  await page.mouse.down()
  await page.mouse.move(b.x+b.width*(reverse ? .15 : .85),b.y+b.height/2,{steps:12})
  await page.mouse.up()
}

for (const reverse of [false,true]) test('math selection includes whole delimiters and Enter explains it '+reverse,async({page})=>{
  const calls:{text:string;instruction:string;context:{text:string}[]}[]=[]
  await page.route('**/api/assist',route=>{
    calls.push(route.request().postDataJSON())
    return route.fulfill({json:{answer:'同样是 $T$ 还是 $F$。'}})
  })
  await page.goto('/#demo')
  await setText(page,'感知功能是 $S$ 还是 $N$。')
  const math=page.locator('.prose .math-view')
  await expect(math).toHaveCount(2)
  await sweep(page,math.nth(reverse?1:0),math.nth(reverse?0:1),reverse)
  const quote=page.locator('.assist-head blockquote')
  await expect(quote.locator('.katex')).toHaveCount(2)
  await expect(quote).toContainText('还是')
  await expect(quote).not.toContainText('$')
  const formula=(await math.first().boundingBox())!
  await expect.poll(async()=>(await quote.boundingBox())!.y).toBeGreaterThan(formula.y+formula.height)
  await expect(page.locator('.explain-tip')).toContainText('直接解释')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('选区答复')).toContainText('同样')
  expect(calls[0]?.text).toBe('$S$ 还是 $N$')
  expect(calls[0]?.instruction).toContain('进一步解释')
  await expect(page.locator('.prose')).toContainText('感知功能是')
  await page.screenshot({path:test.info().outputPath('selected-math.png'),animations:'disabled'})
  const nested=page.locator('.answer-prose .math-view')
  await sweep(page,nested.first(),nested.last())
  await expect(page.locator('.fork-quote .katex')).toHaveCount(2)
  if (!reverse) {
    await page.getByLabel('指令').press('Enter')
    await expect.poll(()=>calls.length).toBe(2)
    expect(calls[1]?.context[0]?.text).toBe('$T$ 还是 $F$')
  }
})

test('height follows content and wrapping, width only changes manually and persists',async({page})=>{
  await page.goto('/#demo')
  const paper=page.getByLabel('母节点')
  const edge=page.getByLabel('右侧调整宽度')
  const width=async()=>Math.round((await paper.boundingBox())!.width)
  await expect.poll(width).toBe(940)
  const height=async()=>Math.round((await paper.boundingBox())!.height)
  const original=await height()
  await setText(page,'一句话。')
  await expect.poll(height).toBeLessThan(original)
  await expect.poll(width).toBe(940)
  await expect(paper.getByText('母节点')).toHaveCount(0)
  await expect(paper).toHaveCSS('border-top-width','0px')
  await expect(paper.locator('.dock')).toHaveCSS('border-top-width','0px')
  const short=await height()
  const initial=await width()
  const rect=(await edge.boundingBox())!
  await page.mouse.move(rect.x+3,rect.y+78)
  await page.mouse.down()
  await page.mouse.move(rect.x+123,rect.y+78,{steps:10})
  await page.mouse.up()
  await expect.poll(width).toBe(initial+120)
  await setText(page,'长文内容'.repeat(350))
  await expect.poll(width).toBe(initial+120)
  await page.reload()
  await expect.poll(width).toBe(initial+120)
  await expect.poll(height).toBeGreaterThan(short+350)
  const wide=await height()
  await edge.dblclick({position:{x:3,y:80}})
  await expect.poll(width).toBe(940)
  await expect.poll(height).toBeGreaterThan(wide)
  await expect(paper.locator('.dock')).not.toBeInViewport()
  await page.getByTitle('适应全部节点').click()
  await expect(paper).toBeInViewport({ratio:.99})
})

test('continuous two-axis wheel pans over text, long documents pan vertically, pinch zooms',async({page})=>{
  await page.goto('/#demo')
  await setText(page,'这是一段正文。'.repeat(400))
  const paper=page.getByLabel('母节点')
  await expect.poll(()=>page.locator('.paper main').evaluate(el=>el.scrollTop)).toBe(0)
  const before=(await paper.boundingBox())!
  await page.mouse.move(560,380)
  await page.mouse.wheel(35,16)
  await expect.poll(async()=>Math.round((await paper.boundingBox())!.x-before.x)).toBe(-35)
  await page.mouse.wheel(0,32)
  await expect.poll(async()=>Math.round((await paper.boundingBox())!.y-before.y)).toBe(-48)
  const top=()=>page.locator('.paper main').evaluate(el=>el.scrollTop)
  expect(await top()).toBe(0)
  await page.keyboard.down('Alt')
  await page.mouse.wheel(0,42)
  await page.keyboard.up('Alt')
  await expect.poll(async()=>Math.round((await paper.boundingBox())!.y-before.y)).toBe(-90)
  expect(await top()).toBe(0)
  await paper.dispatchEvent('wheel',{ctrlKey:true,deltaY:-40,clientX:560,clientY:380})
  await expect.poll(async()=>(await paper.boundingBox())!.width).toBeGreaterThan(before.width)
})

test('removed paragraphs disappear from the model prompt after edit and draft recovery',async({page})=>{
  const file='../apps/web/messages.mjs'
  const {messagesFor}=await import(file)
  const prompts:string[]=[]
  await page.route('**/api/assist',route=>{
    const request=route.request().postDataJSON()
    prompts.push(JSON.stringify(messagesFor(request)))
    return route.fulfill({contentType:'application/x-ndjson',body:'{"delta":"完成"}\n{"done":true}\n'})
  })
  await page.goto('/#demo')
  await setText(page,'## 结构对应\n\n应保留首段。\n\n感觉判断已经删除。\n\n理性判断已经删除。')
  const body=page.getByLabel('文稿正文')
  await body.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.down('Control')
  await page.keyboard.down('Shift')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.up('Shift')
  await page.keyboard.up('Control')
  await page.keyboard.press('Delete')
  await expect(body).not.toContainText('已经删除')
  await expect(body).toContainText('应保留首段')
  await expect(page.getByText('上下文')).toHaveCount(0)
  for (let i=0;i<2;i++) {
    if (i) await page.reload()
    await expect(body).not.toContainText('已经删除')
    await page.getByLabel('继续话题').fill('请概括')
    await page.getByLabel('继续话题').press('Enter')
    await expect.poll(()=>prompts.length).toBe(i+1)
    expect(prompts[i]).toContain('应保留首段')
    expect(prompts[i]).not.toContain('已经删除')
    await expect(page.getByLabel('停止写入')).toHaveCount(0)
  }
})

test('a formatted selection keeps emphasis and can be deleted without losing adjacent characters',async({page})=>{
  await page.goto('/#demo')
  await setText(page,'上文 **重要** 内容 $N$。')
  const body=page.getByLabel('文稿正文')
  const bold=body.locator('strong'), n=body.locator('.math-view')
  const a=(await bold.boundingBox())!, b=(await n.boundingBox())!
  await page.mouse.move(a.x+1,a.y+a.height/2)
  await page.mouse.down()
  await page.mouse.move(b.x+b.width*.75,b.y+b.height/2,{steps:9})
  await page.mouse.up()
  const quote=page.locator('.assist-head blockquote')
  await expect(quote.locator('strong')).toHaveText('重要')
  await expect(quote.locator('.katex')).toHaveCount(1)
  await page.keyboard.press('Delete')
  await expect(body).toHaveText('上文 。')
  await expect(body.locator('.math-view')).toHaveCount(0)
})

test('monochrome reading layout with nested lists, math and a long note',async({page})=>{
  await page.setViewportSize({width:1400,height:960})
  await page.goto('/#demo')
  await page.getByLabel('文稿标题').fill('从对称性理解代数恒等式')
  await setText(page,[
    '已知三个数的和与两两乘积之和，怎样求出它们的平方和？先看表达式中有哪些**对称结构**，再决定从哪里入手。',
    '## 第一步　找出已知量',
    '- **先展开完全平方**，留意交叉项的系数。\n  1. 两项相加时，$(a+b)^2=a^2+2ab+b^2$。\n  2. 变成三项后，每一对变量都会出现两次。\n- **再整理同类项**，把已知条件移到等号的同一侧。',
    '$$(a+b+c)^2=a^2+b^2+c^2+2(ab+bc+ca)$$',
    '## 第二步　代入数值并检查',
    '如果 $a+b+c=6$，且 $ab+bc+ca=11$，只需要代入刚才得到的等式。',
    '1. **计算平方和**　$6^2-2\\times 11=14$。\n2. **检查结论**　取 $a=1$、$b=2$、$c=3$，可以得到同样的结果。'
  ].join('\n\n'))
  const paper=page.getByLabel('母节点')
  await expect(paper.locator('ul ol li')).toHaveCount(2)
  await expect(paper.locator('.math-block')).toHaveCount(1)
  await page.mouse.move(20,50)
  await page.screenshot({path:test.info().outputPath('reading.png'),animations:'disabled'})
  await page.setViewportSize({width:1120,height:680})
  await expect(paper.locator('.dock')).not.toBeInViewport()
  const controls=(await page.locator('.tools').boundingBox())!
  const note=(await paper.boundingBox())!
  expect(controls.x).toBeGreaterThan(note.x+note.width)
  await page.screenshot({path:test.info().outputPath('long-note.png'),animations:'disabled'})
  const dock=paper.locator('.dock')
  const gap=async()=>{
    const d=(await dock.boundingBox())!, p=(await paper.boundingBox())!
    return Math.round(p.y+p.height-d.y-d.height)
  }
  expect(await gap()).toBe(24)
  await page.mouse.move(520,360)
  await page.mouse.wheel(0,318)
  await expect(dock).toBeInViewport()
  expect(await gap()).toBe(24)
  await paper.getByLabel('文稿正文').focus()
  await page.keyboard.press('Control+End')
  await expect(paper.locator('ol li').last()).toBeInViewport()
  await page.keyboard.insertText('检查完成')
  // A trailing editable paragraph may follow the last ordered list.
  const end=paper.locator('.prose > :last-child')
  await expect(end).toContainText('检查完成')
  await expect.poll(async()=>{
    const last=(await end.boundingBox())!
    return last.y+last.height < (await paper.locator('.dock').boundingBox())!.y
  }).toBe(true)
})

test('hovering KaTeX glyphs keeps both axes of canvas movement',async({page})=>{
  await page.goto('/#demo')
  await setText(page,'内联 $x$\n\n$$N(0,\\sigma^2)$$')
  const paper=page.getByLabel('母节点')
  for (const selector of ['.math-view:not(.math-block)','.math-block']) {
    const wrapper=paper.locator(selector)
    const glyph=wrapper.locator('.katex-html .mord.mathnormal').first()
    await expect(glyph).toBeVisible()
    await glyph.hover()
    await expect(wrapper).not.toHaveAttribute('title',/.+/)
    const start=(await paper.boundingBox())!
    await page.mouse.wheel(23,37)
    await expect.poll(async()=>Math.round((await paper.boundingBox())!.y-start.y)).toBe(-37)
    expect(Math.round((await paper.boundingBox())!.x-start.x)).toBe(-23)
  }
})

test('font sizes are independent of zoom, locally persisted and resettable',async({page})=>{
  await page.goto('/')
  const settings=page.getByRole('button',{name:'设置',exact:true})
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await settings.click()
  const slider=page.getByRole('slider',{name:'正文字号'})
  await expect(slider).toHaveValue('20')
  await page.getByLabel('增大正文字号').click()
  await slider.press('ArrowRight')
  await page.getByLabel('增大界面字号').click()
  await expect(page.locator('.type-preview')).toHaveCSS('font-size','22px')
  await page.getByText('完成',{exact:true}).click()
  await page.goto('/#demo')
  const body=page.getByLabel('文稿正文')
  await expect(body).toHaveCSS('font-size','22px')
  await expect(page.locator('.actions')).toHaveCSS('font-size','17px')
  await page.reload()
  await expect(body).toHaveCSS('font-size','22px')
  await page.evaluate(()=>document.fonts.ready)
  const loaded=await page.evaluate(()=>Array.from(document.fonts).filter(f=>f.status==='loaded').map(f=>f.family))
  expect(loaded.join(' ')).toContain('Google Sans Flex')
  expect(loaded.join(' ')).toContain('Noto Sans SC')
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await settings.click()
  await page.screenshot({path:test.info().outputPath('settings.png'),animations:'disabled'})
  await page.getByLabel('界面字号',{exact:true}).press('End')
  await slider.press('End')
  await expect(body).toHaveCSS('font-size','26px')
  await page.setViewportSize({width:390,height:840})
  await page.getByText('完成',{exact:true}).click()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await settings.click()
  await page.getByText('恢复默认').click()
  await page.keyboard.press('Escape')
  await expect(body).toHaveCSS('font-size','20px')
  await expect(page.getByTitle('居中当前节点并恢复比例')).toHaveText('100%')
})

test('reverse creation, reflow, section folds and manual placement preserve source lines',async({page})=>{
  await page.route('**/api/assist',route=>route.fulfill({json:{answer:'方案说明。'.repeat(18)}}))
  await page.goto('/#demo')
  await setText(page,'## 背景\n\n用户需求\n\n## 方向\n\n首期产品形态')
  const root=page.locator('.paper.root')
  const branches=page.locator('.paper.child')
  const upper=branches.nth(1),lower=branches.first()
  for (const i of [1,0]) {
    await root.getByTitle('居中阅读').click()
    const r=await root.locator('.prose p').nth(i).evaluate(el=>{
      const range=document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().toJSON()
    })
    await page.mouse.move(r.left+1,r.top+r.height/2)
    await page.mouse.down()
    await page.mouse.move(r.right-1,r.top+r.height/2,{steps:8})
    await page.mouse.up()
    await page.getByLabel('指令').press('Enter')
    await page.getByRole('button',{name:'展开为节点'}).click()
    await expect(branches.nth(1-i).locator('main')).toBeVisible()
  }
  const y=async(el:Locator)=>(await el.boundingBox())!.y
  async function check(folded=false) {
    for (const i of [0,1]) {
      const start=folded && !i ? root.locator('h2').first() : root.locator('.branch-mark').nth(i)
      const line=page.locator('.links g').nth(1-i)
      await expect.poll(async()=>{
        const mark=(await start.boundingBox())!,dot=(await line.locator('circle').first().boundingBox())!
        return Math.abs(mark.y+mark.height/2-dot.y-dot.height/2)
      }).toBeLessThan(2)
    }
    await expect.poll(async()=>await y(lower)-await y(upper)-(await upper.boundingBox())!.height).toBeGreaterThan(0)
  }
  await root.getByTitle('居中阅读').click()
  await check()
  await page.getByTitle('适应全部节点').click()
  await check()
  await expect.poll(()=>lower.evaluate(el=>el.style.transform)).toBe('')
  const original=await y(lower)
  await root.getByTitle('收起章节 背景').click()
  await check(true)
  await root.getByTitle('展开章节 背景').click()
  await expect.poll(async()=>Math.abs(await y(lower)-original)).toBeLessThan(1)
  await upper.getByTitle('收起节点').click()
  await expect.poll(()=>y(lower)).toBeLessThan(original-30)
  await upper.getByTitle('展开节点').click()
  await expect.poll(async()=>Math.abs(await y(lower)-original)).toBeLessThan(1)
  const spacing=await y(lower)-await y(upper)
  const body=upper.locator('.prose')
  const text=await body.locator('p').first().innerText()
  async function editParagraph(value:string) {
    await body.focus()
    await body.locator('p').first().evaluate(el=>{
      const range=document.createRange()
      range.selectNodeContents(el)
      const selection=window.getSelection()!
      selection.removeAllRanges()
      selection.addRange(range)
    })
    await page.keyboard.insertText(value)
  }
  await editParagraph('长文内容'.repeat(150))
  await expect.poll(async()=>await y(lower)-await y(upper)).toBeGreaterThan(spacing+80)
  await check()
  await editParagraph(text)
  await expect.poll(async()=>Math.abs(await y(lower)-await y(upper)-spacing)).toBeLessThan(1)
  await page.getByTitle('适应全部节点').click()
  await expect.poll(()=>lower.evaluate(el=>el.style.transform)).toBe('')
  const beforeDrag=await y(lower)
  const handle=(await lower.locator('.handle').boundingBox())!
  await page.mouse.move(handle.x+2,handle.y+3)
  await page.mouse.down()
  await page.mouse.move(handle.x+2,handle.y+83,{steps:5})
  await page.mouse.up()
  await upper.getByTitle('收起节点').click()
  await expect.poll(async()=>Math.abs(await y(lower)-beforeDrag-80)).toBeLessThan(2)
  await page.getByRole('button',{name:'自动排布'}).click()
  await check()
  await expect(upper.getByTitle('展开节点')).toBeVisible()
  await expect(root.getByTitle('居中阅读').locator('circle')).toHaveCount(1)
  await lower.locator('input.title').click()
  const active=page.locator('.links [data-active=true]')
  await expect(active).toHaveAttribute('data-child',(await lower.getAttribute('data-id'))!)
  await expect(active.locator('path')).toHaveCSS('stroke','rgb(48, 91, 234)')
  await root.locator('input.title').click()
  await expect(active).toHaveCount(0)
  await lower.locator('input.title').fill('首期产品形态与验证方法')
  const before=await page.locator('.scene').getAttribute('style')
  await page.getByText('标题概览',{exact:true}).click()
  const map=page.getByRole('navigation',{name:'探索路线图'})
  await expect(map.locator('button')).toHaveCount(3)
  await expect(map.locator('svg path')).toHaveCount(2)
  await expect(root.locator('.prose')).toBeHidden()
  const short=map.getByRole('button',{name:'用户需求'})
  const long=map.getByRole('button',{name:'首期产品形态与验证方法'})
  await expect(short).toBeInViewport()
  await expect(long).toBeInViewport()
  expect((await short.boundingBox())!.width).toBeLessThan((await long.boundingBox())!.width)
  expect(await y(short)).toBeLessThan(await y(long))
  await page.getByText('返回正文').click()
  await expect(page.locator('.scene')).toHaveAttribute('style',before!)
  await expect(upper.getByTitle('展开节点')).toBeVisible()
  await page.getByText('标题概览',{exact:true}).click()
  await long.click()
  await expect(map).toHaveCount(0)
  await expect(lower.locator('.prose')).toBeInViewport()
  await expect(upper.getByTitle('展开节点')).toBeVisible()
})
