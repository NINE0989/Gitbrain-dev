import { arrange } from '../packages/runtime/src/relevance.ts'
import { test, expect, type Page } from '@playwright/test'

async function highlight(page: Page) {
  const body = page.getByRole('textbox', {name: '文稿正文'})
  const box = await body.locator('h2').first().evaluate(el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().toJSON()
  })
  await page.mouse.move(box.left + 1, box.top + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.right - 1, box.top + box.height / 2, {steps: 8})
  await page.mouse.up()
  await expect(page.locator('.assist blockquote')).toHaveText('用户需求')
  await expect(page.getByLabel('选区操作')).toBeVisible()
  await expect(page.getByLabel('指令')).toBeVisible()
  await expect(page.getByLabel('文稿正文')).toBeFocused()
  return body
}

test('selection shows an input without taking editor focus and never auto-sends', async ({ page }) => {
  const calls: string[] = []
  page.on('request', req => { if (req.method() === 'POST') calls.push(req.url()) })
  await page.goto('/#demo')
  await expect(page.getByLabel('选区操作')).toHaveCount(0)
  const body = await highlight(page)
  await expect(page.getByLabel('指令')).toBeVisible()
  await expect(page.getByLabel('文稿正文')).toBeFocused()
  await expect(page.locator('blockquote')).toHaveText('用户需求')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('指令')).toBeFocused()
  await page.getByLabel('指令').fill('哪些条件还不明确？')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(calls).toHaveLength(0)
  await expect(body).toContainText('用户需求')
  await expect(page.getByRole('button',{name:'保存',exact:true})).toBeDisabled()
})

test('merge a branch, save and restore a previous version', async ({page}) => {
  await page.route('**/api/assist',route=>route.fulfill({json:{answer:'目标用户'}}))
  await page.goto('/#demo')
  const body = await highlight(page)
  await page.getByLabel('指令').fill('改为目标用户')
  await page.getByLabel('指令').press('Enter')
  await page.getByText('替换选区').click()
  await expect(body.locator('h2').first()).toHaveText('目标用户')
  await expect(body).toContainText('整理一份项目文档时')
  await page.keyboard.press('Control+s')
  await expect(page.getByLabel('版本历史')).toContainText('v2')
  await page.getByLabel('版本历史').click()
  await expect(page.locator('.timeline > details > blockquote')).toContainText('用户需求')
  await expect(page.locator('.timeline details details blockquote')).toContainText('用户需求')
  await page.getByText(/初始文稿/).click()
  await page.getByText('恢复为草稿').click()
  await expect(body.locator('h2').first()).toHaveText('用户需求')
  await page.getByRole('button', {name:'保存'}).click()
  await expect(page.getByLabel('版本历史')).toContainText('v3')
})

test('recover old uncommitted text in version history and keep the document intact', async ({page}) => {
  await page.addInitScript(() => sessionStorage.setItem('gitbrain:demo:workspace:1', JSON.stringify({
    active: {target: {base: {revision:'3'}, original: '原句'}, text: '未提交的旧版草稿'},
    saved: [], custom: [{label:'资料', text:'讨论摘录', id:'custom'}]
  })))
  await page.goto('/#demo')
  await page.getByRole('button',{name:'版本历史'}).click()
  await page.getByText(/旧版素材/).click()
  await expect(page.locator('.previous-clips')).toContainText('未提交的旧版草稿')
  await expect(page.locator('.previous-clips')).toContainText('讨论摘录')
  await page.getByLabel('关闭').click()
  await expect(page.locator('.prose')).not.toContainText('未提交的旧版草稿')
})

test('cancel a delayed rewrite without replacing subsequent edits', async ({page}) => {
  const requests: unknown[] = []
  await page.route('**/api/assist', async route => {
    if (route.request().method() === 'GET') return route.fulfill({json:{ready:true, model:'test'}})
    const data=route.request().postDataJSON()
    requests.push({...data,context:arrange({...data.query,question:data.instruction})})
    await page.waitForSelector('.assist', {state:'detached'})
    await route.fulfill({json:{answer:'过时结果'}}).catch(() => {})
  })
  await page.goto('/#demo')
  const body = await highlight(page)
  await expect(page.getByLabel('指令')).toBeVisible()
  await expect(page.getByLabel('文稿正文')).toBeFocused()
  await page.getByLabel('指令').fill('缩短')
  await page.getByRole('button',{name:'发送',exact:true}).click()
  await expect.poll(() => requests).toEqual([expect.objectContaining({
    action:'selection', text:'用户需求', instruction:'缩短', turns:[],
    context: expect.arrayContaining([expect.objectContaining({text:'GitBrain 产品方案'}),expect.objectContaining({text:expect.stringContaining('整理一份项目文档')})])
  })])
  await expect(page.locator('.assist .waiting')).toContainText('正在等待回答')
  await page.getByText('停止生成').click()
  await expect(page.locator('.assist .waiting')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await body.click()
  await page.keyboard.insertText('保留文字')
  await expect(body).toContainText('保留文字')
  await page.unrouteAll({behavior:'wait'})
  await expect(body).not.toContainText('过时结果')
})

test('popover follows the selection head and scrolling without blocking the editor', async ({page}) => {
  await page.setViewportSize({width: 990, height: 620})
  await page.goto('/#demo')
  const body = await highlight(page)
  await expect(page.getByLabel('指令')).toBeVisible()
  await expect(page.getByLabel('文稿正文')).toBeFocused()
  const panel = page.getByRole('dialog', {name:'选区操作'})
  await expect(panel).toHaveAttribute('aria-modal','false')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(panel).not.toContainText(/deepseek/i)
  const start = await panel.boundingBox()
  expect(start!.x).toBeLessThan(280)
  await page.mouse.move(850,350)
  await page.mouse.wheel(0,120)
  await expect.poll(async () => (await panel.boundingBox())?.y ?? Infinity).toBeLessThan(start!.y - 20)
  await page.getByLabel('指令').fill('这是什么意思？')
  const box = await body.locator('h2').nth(1).evaluate(el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().toJSON()
  })
  await page.mouse.move(box.right - 1, box.top + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.left + 1, box.top + box.height / 2, {steps: 6})
  await page.mouse.up()
  await expect(panel.locator('blockquote')).toHaveText('首期产品形态')
  await expect(page.getByLabel('指令')).toHaveValue('这是什么意思？')
  await page.setViewportSize({width:390,height:740})
  await expect.poll(async () => {
    const rect = await panel.boundingBox()
    return !!rect && rect.x >= 0 && rect.x + rect.width <= 390 && rect.y >= 100 && rect.y+rect.height <= 740
  }).toBeTruthy()
  const activeLine = body.locator('h2').nth(1)
  const line = await activeLine.boundingBox()
  const mobile = await panel.boundingBox()
  expect(mobile!.y >= line!.y + line!.height || mobile!.y + mobile!.height <= line!.y).toBeTruthy()
  await activeLine.click({ position: { x: 7, y: 12 }, timeout: 2000 })
  await expect(panel).toHaveCount(0)
})

test('automatic context follows current selection and follow-ups without a picker', async ({page}) => {
  const sent: {text:string; context:{label:string;text:string}[]; turns:unknown[]}[] = []
  await page.route('**/api/assist', async route => {
    if (route.request().method() === 'GET') return route.fulfill({json:{ready:true,model:'deepseek-flash'}})
    const data=route.request().postDataJSON()
    sent.push({...data,context:arrange({...data.query,question:data.instruction})})
    await route.fulfill({json:{answer:'依据文稿说明'}})
  })
  await page.goto('/#demo')
  await highlight(page)
  await expect(page.getByLabel('指令')).toBeVisible()
  await expect(page.getByLabel('文稿正文')).toBeFocused()
  await expect(page.getByText(/上下文|参考段落/)).toHaveCount(0)
  await page.getByLabel('指令').fill('验收标准和交付要求是什么？')
  await page.getByRole('button',{name:'发送',exact:true}).click()
  await expect(page.getByLabel('选区答复')).toContainText('依据文稿说明')
  await page.getByLabel('指令').fill('具体呢？')
  await page.getByLabel('指令').press('Enter')
  await expect.poll(()=>sent.length).toBe(2)
  const text=sent[0]?.context.map(c=>c.text).join(' ')
  expect(text).toContain('GitBrain 产品方案')
  expect(text).toContain('整理一份项目文档')
  expect(text).toContain('验收标准')
  expect(sent[1]?.turns).toEqual([{question:'验收标准和交付要求是什么？',answer:'依据文稿说明'}])
  expect(sent[1]?.context.some(c=>c.label==='文稿标题')).toBe(true)
  expect(sent[1]?.text).toBe('用户需求')
})

test('one selection field accepts edits and questions, applies only on confirmation and supports undo', async({page})=>{
  const posted:string[]=[]
  await page.route('**/api/assist',route=>{
    posted.push(route.request().postDataJSON().action)
    return route.fulfill({json:{answer:'**目标**用户'}})
  })
  await page.goto('/#demo')
  const body=await highlight(page)
  const input=page.getByLabel('指令')
  await expect(page.getByRole('button',{name:/^追问$|^改写$/})).toHaveCount(0)
  await input.fill('改成目标用户')
  await input.press('Enter')
  await expect(page.getByLabel('选区答复').locator('strong')).toHaveText('目标')
  expect(posted).toEqual(['selection'])
  await expect(body.locator('h2').first()).toHaveText('用户需求')
  await page.getByRole('button',{name:'替换选区'}).click()
  await expect(body.locator('h2 strong')).toHaveText('目标')
  await expect(body.locator('h2').first()).toHaveText('目标用户')
  await expect(page.getByLabel('选区操作')).toHaveCount(0)
  await body.press('Control+z')
  await expect(body.locator('h2').first()).toHaveText('用户需求')
})

test('keyboard selection waits for Shift release and Escape returns to the editor', async({page})=>{
  await page.goto('/#demo')
  const body=page.getByLabel('文稿正文')
  await body.focus()
  await page.keyboard.press('Control+Home')
  await page.keyboard.down('Shift')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('选区操作')).toHaveCount(0)
  await page.keyboard.up('Shift')
  await expect(page.getByLabel('指令')).toBeVisible()
  await expect(page.getByLabel('文稿正文')).toBeFocused()
  await expect(page.locator('.assist blockquote')).toHaveText('用户')
  await page.keyboard.press('Escape')
  await expect(body).toBeFocused()
  await expect(page.getByLabel('选区操作')).toHaveCount(0)
})

test('failed selection can be retried without editing the document', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'})
  const sent:string[]=[]
  await page.route('**/api/assist',async route=>{
    if (route.request().method()==='GET') return route.fulfill({json:{ready:true,model:'test'}})
    sent.push(route.request().postDataJSON().instruction)
    return sent.length===1 ? route.fulfill({status:503,json:{error:'服务暂不可用'}})
      : route.fulfill({json:{answer:'目标用户'}})
  })
  await page.goto('/#demo')
  const body=await highlight(page)
  await page.keyboard.press('Tab')
  await page.getByLabel('指令').fill('缩短')
  await page.getByLabel('指令').press('Enter')
  await expect(page.locator('.assist [role=alert]')).toContainText('追问失败')
  await expect(page.getByLabel('指令')).toHaveValue('缩短')
  await page.getByRole('button',{name:'重试'}).press('Enter')
  await expect(page.locator('.assist .response')).toContainText('目标用户')
  await expect(page.locator('.assist [role=alert]')).toHaveCount(0)
  expect(sent).toEqual(['缩短','缩短'])
  await expect(body.locator('h2').first()).toHaveText('用户需求')
})

test('closing the popover keeps the pending highlight and answer',async ({page})=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  let count=0
  await page.route('**/api/assist',async route=>{
    if (route.request().method()==='GET') return route.fulfill({json:{ready:true,model:'test'}})
    count++
    await gate
    await route.fulfill({json:{answer:'后台结果'}})
  })
  await page.goto('/#demo')
  const body=await highlight(page)
  await page.keyboard.press('Enter')
  try {
    await expect(page.locator('.assist [role=status]')).toContainText('收起后继续生成')
    await page.getByTitle('收起，继续后台追问').click()
    await expect(page.locator('.assist')).toBeHidden()
    await expect(body.locator('.branch-mark')).toHaveText('用户需求')
    await body.locator('.branch-mark').click()
    await expect(page.getByTitle('收起，继续后台追问')).toBeVisible()
    await expect(page.locator('.assist .waiting')).not.toContainText('收起后继续生成')
    await page.getByTitle('收起，继续后台追问').click()
  } finally { release() }
  await body.locator('.branch-mark').click()
  await expect(page.getByLabel('选区答复')).toContainText('后台结果')
  expect(count).toBe(1)
})

test('background hint is shown once per browser; close and stop stay distinct across reloads',async({page})=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/api/assist',async route=>{
    if (route.request().method()==='GET') return route.fulfill({json:{ready:true,model:'test'}})
    await gate
    await route.fulfill({json:{answer:'已停止的回答'}}).catch(()=>{})
  })
  await page.goto('/#demo')
  try {
    for (const first of [true,false]) {
      if (!first) await page.reload()
      const body=await highlight(page)
      await page.keyboard.press('Enter')
      const waiting=page.locator('.assist .waiting')
      await expect(waiting).toContainText('等待')
      await expect(waiting.getByText(/收起后继续生成/)).toHaveCount(first?1:0)
      await expect(page.getByTitle('收起，继续后台追问')).toBeVisible()
      await page.getByRole('button',{name:'停止生成'}).click()
      await expect(waiting).toHaveCount(0)
      await expect(body.locator('.branch-mark')).toHaveCount(0)
      await expect(page.getByTitle('关闭 (Esc)')).toBeVisible()
    }
  } finally { release() }
})

for (const action of ['Enter','重试','发送','修改指令']) {
  test('failed expansion preserves its intent until edited · '+action,async({page})=>{
    const sent:string[]=[]
    await page.route('**/api/assist',route=>{
      sent.push(route.request().postDataJSON().instruction)
      if (sent.length===2) return route.fulfill({status:503,json:{error:'请稍后重试'}})
      return route.fulfill({json:{answer:sent.length===1?'初始回答':'再次回答'}})
    })
    await page.goto('/#demo')
    const body=await highlight(page)
    await page.keyboard.press('Enter')
    const panel=page.getByLabel('选区操作')
    await expect(panel.locator('.response')).toContainText('初始回答')
    const field=panel.getByLabel('指令')
    await field.fill('补充例子')
    await panel.getByRole('button',{name:'追问并展开'}).click()
    await expect(panel.getByRole('alert')).toContainText('追问失败')
    await panel.getByLabel('关闭',{exact:true}).click()
    await body.locator('.branch-mark').first().click()
    await expect(field).toHaveValue('补充例子')
    const changed=action==='修改指令'
    if (changed) {
      await field.fill('只在这里回答')
      await expect(panel.getByRole('alert')).toHaveCount(0)
    }
    if (changed || action==='Enter') await field.press('Enter')
    else await panel.getByRole('button',{name:action,exact:true}).click()
    if (changed) {
      await expect(panel.locator('.response')).toContainText('再次回答')
      await expect(page.locator('.paper.child')).toHaveCount(0)
    } else {
      await expect(page.locator('.paper.child .prose')).toContainText('再次回答')
      await expect(page.locator('.paper.child')).toHaveCount(1)
    }
    expect(sent.slice(1)).toEqual(['补充例子',changed?'只在这里回答':'补充例子'])
    await expect(body.locator('h2').first()).toHaveText('用户需求')
  })
}
