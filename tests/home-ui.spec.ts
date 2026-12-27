import { test, expect, type Page } from '@playwright/test'

const HINT = '从一句话，展开思路'
const NOTICE = '先写下一句，再开始起稿。'

async function boxOf(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox()
  if (!box) throw new Error('No bounding box for ' + selector)
  return box
}

test('the hint types once, never enters the draft and respects motion preferences', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const hint = page.locator('.prompt-hint > span')
  await expect(field).toHaveValue('')
  await expect(hint).toHaveCSS('font-weight', '450')
  await expect(hint).toHaveCSS('animation-name', 'gb-reveal')
  await expect(hint).toHaveCSS('animation-timing-function', 'steps(' + HINT.length + ')')
  const caret = await page.locator('.prompt-hint').evaluate(el => {
    const style = getComputedStyle(el, '::before')
    return { animation: style.animationName, rightEdge: parseFloat(style.marginLeft) + parseFloat(style.width) }
  })
  expect(caret.animation).toBe('blink')
  expect(caret.rightEdge).toBeLessThan(0)
  await field.press('a')
  await expect(field).toHaveValue('a')
  await expect(page.locator('.prompt-hint')).toHaveCount(0)
  await expect(field).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)')
  await field.clear()
  await expect(hint).toHaveCSS('animation-name', 'none')
  await expect(hint).toHaveText(HINT)
  await page.getByRole('button', {name:'暂停动效'}).click()
  await page.reload()
  await expect(hint).toHaveCSS('animation-name', 'none')
  await page.getByRole('button', {name:'播放动效'}).click()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.reload()
  await expect(hint).toHaveCSS('animation-name', 'none')
  await expect(hint).toHaveText(HINT)
})

test('empty and whitespace input: hint/caret contract holds, refusal is polite, and nothing submits', async ({ page }) => {
  const assists: string[] = []
  await page.route('**/api/assist', route => {
    assists.push(route.request().url())
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"不应出现"}\n{"done":true}\n' })
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  await expect(field).toBeFocused()
  await expect(field).toHaveAttribute('aria-describedby', 'input-help')
  await expect(page.locator('.prompt-hint')).toBeVisible()
  await expect(page.locator('.prompt-hint')).toHaveText(HINT)
  await expect(page.locator('.prompt-hint')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.getByText(HINT, {exact:true})).toHaveCount(1)
  await expect(page.locator('.home')).not.toContainText('先写初稿')
  await expect(page.locator('.gb-controls kbd')).toHaveText(['Enter ↵', 'Shift', 'Enter'])
  await expect(page.locator('.home-send svg')).toBeVisible()
  await expect(field).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)')
  await expect(page.locator('.gb-button-primary')).toBeDisabled()
  await expect(page.getByRole('button', { name: /开启话题|直接写作/ })).toHaveCount(0)
  await expect(page.locator('.gb-notice')).toHaveText('')
  await expect(page.locator('.gb-controls')).not.toContainText(/模型起稿|开始起稿/)

  // Empty Enter: no navigation, no request, focus stays, refusal is announced.
  await field.press('Enter')
  await expect(page.locator('.gb-notice')).toHaveText(NOTICE)
  await expect(page.locator('.gb-notice')).toBeVisible()
  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()
  expect(new URL(page.url()).hash).toBe('')
  expect(assists).toHaveLength(0)

  // One space unmounts the hint and shows the native caret, but is not submittable.
  await field.fill(' ')
  await expect(page.locator('.prompt-hint')).toHaveCount(0)
  await expect(field).toHaveValue(' ')
  await expect(field).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)')
  await expect(page.locator('.gb-button-primary')).toBeDisabled()
  await expect(page.locator('.gb-notice')).toHaveText(NOTICE)
  await field.press('Enter')
  await expect(page.locator('.gb-notice')).toHaveText(NOTICE)
  await expect(field).toBeFocused()
  await expect(page.locator('.home')).toBeVisible()
  expect(new URL(page.url()).hash).toBe('')
  expect(assists).toHaveLength(0)

  // Full-width space and newline are whitespace too: no buttons, no submit.
  for (const blank of ['\u3000', '\n', ' \u3000\n ']) {
    await field.fill(blank)
    await expect(page.locator('.prompt-hint')).toHaveCount(0)
    await expect(page.locator('.gb-button-primary')).toBeDisabled()
    await expect(page.locator('.gb-notice')).toHaveText(NOTICE)
    await field.press('Enter')
    await expect(field).toHaveValue(blank)
    await expect(page.locator('.home')).toBeVisible()
    await expect(field).toBeFocused()
    expect(new URL(page.url()).hash).toBe('')
    expect(assists).toHaveLength(0)
  }
  await expect(page.getByRole('alert')).toHaveCount(0)

  // The first real character clears the refusal and enables drafting.
  await field.fill('自')
  await expect(page.locator('.gb-notice')).toHaveText('')
  await expect(page.getByRole('button', { name: '发送话题', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '换行', exact: true })).toBeVisible()
  await expect(page.locator('.gb-button-primary')).toBeEnabled()

  // Deleting back to whitespace disables drafting without reviving the old notice.
  await field.fill(' ')
  await expect(page.locator('.gb-button-primary')).toBeDisabled()
  await expect(page.locator('.gb-notice')).toHaveText('')
  await field.press('Enter')
  await expect(page.locator('.gb-notice')).toHaveText(NOTICE)
  expect(assists).toHaveLength(0)
  expect(new URL(page.url()).hash).toBe('')
})

test('换行 inserts a newline at the caret, replaces a selection, and restores focus; Enter submits once', async ({ page }) => {
  let assists = 0
  await page.route('**/api/assist', route => {
    assists++
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"初稿内容"}\n{"done":true}\n' })
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  await field.fill('第一行')
  await field.press('Shift+Enter')
  await page.keyboard.insertText('第二行')
  await expect(field).toHaveValue('第一行\n第二行')
  await expect(page.locator('.prompt-hint')).toHaveCount(0)
  expect(assists).toBe(0)

  const primary = page.getByRole('button', { name: '发送话题', exact: true })
  const newline = page.getByRole('button', { name: '换行', exact: true })
  await expect(primary).toBeVisible()
  await expect(newline).toBeVisible()
  for (const button of [primary, newline]) {
    const box = (await button.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.width).toBeGreaterThanOrEqual(44)
  }
  await expect(primary).toHaveCSS('background-color', 'rgb(27, 27, 27)')

  // Caret in the middle of the first line.
  await field.evaluate((el: HTMLTextAreaElement) => { el.focus(); el.setSelectionRange(1, 1) })
  await field.evaluate((el: HTMLTextAreaElement) => {
    ;(window as any).__blurCount = 0
    el.addEventListener('blur', () => { (window as any).__blurCount++ })
  })
  await newline.click()
  await expect(field).toHaveValue('第\n一行\n第二行')
  await expect(field).toBeFocused()
  // Pointer down was prevented, so the textarea (and an on-screen keyboard) never lost focus.
  expect(await page.evaluate(() => (window as any).__blurCount)).toBe(0)
  expect(await field.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])).toEqual([2, 2])

  // A selected range is replaced by the newline.
  await field.evaluate((el: HTMLTextAreaElement) => { el.focus(); el.setSelectionRange(1, 4) })
  await newline.click()
  await expect(field).toHaveValue('第\n\n第二行')
  await expect(field).toBeFocused()
  expect(await field.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])).toEqual([2, 2])

  // Keyboard activation of the secondary button must work too (no pointerdown involved).
  await field.evaluate((el: HTMLTextAreaElement) => { const n = el.value.length; el.setSelectionRange(n, n) })
  await newline.focus()
  await page.keyboard.press('Enter')
  await expect(field).toHaveValue('第\n\n第二行\n')
  await expect(field).toBeFocused()
  expect(await field.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])).toEqual([7, 7])

  // Keyboard activation of the primary button goes through the same one submit path.
  await primary.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.paper.root input.title')).toHaveValue('第')
  await expect(page.locator('.paper.root .prose')).toContainText('初稿内容')
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(assists).toBe(1)
})

test('a coarse-pointer touch context shows the actual actions and can add a line and submit by tap', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  let assists = 0
  try {
    const page = await context.newPage()
    await page.route('**/api/assist', route => {
      assists++
      return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"触屏初稿"}\n{"done":true}\n' })
    })
    await page.goto((baseURL || 'http://127.0.0.1:4189') + '/')
    await expect(page.locator('.gb-button-primary')).toBeVisible()
    await expect(page.locator('.gb-button-secondary')).toBeVisible()
    await expect(page.locator('.gb-controls kbd:visible')).toHaveCount(0)
    const field = page.getByLabel('开启话题')
    await expect(field).toBeFocused()
    await field.fill('触屏写两行')
    await page.getByRole('button', { name: '换行', exact: true }).tap()
    await expect(field).toHaveValue('触屏写两行\n')
    await expect(field).toBeFocused()
    await page.getByRole('button', { name: '发送话题', exact: true }).tap()
    await expect(page.locator('.paper.root input.title')).toHaveValue('触屏写两行')
    expect(assists).toBe(1)
  } finally {
    await context.close()
  }
})

test('buttons ignore pointer and click while an IME composition is active; the 229 guard stays', async ({ page }) => {
  let assists = 0
  await page.route('**/api/assist', route => {
    assists++
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"好"}\n{"done":true}\n' })
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  await field.fill('组合中')
  const primary = page.getByRole('button', { name: '发送话题', exact: true })
  const newline = page.getByRole('button', { name: '换行', exact: true })
  await field.dispatchEvent('compositionstart')
  await primary.click()
  await newline.click()
  await expect(page.locator('.home')).toBeVisible()
  await expect(field).toHaveValue('组合中')
  expect(assists).toBe(0)
  await field.dispatchEvent('compositionend')
  await newline.click()
  await expect(field).toHaveValue('组合中\n')
  await expect(field).toBeFocused()
  expect(assists).toBe(0)

  // A Safari-like keydown: compositionend already fired, but keyCode stays 229.
  await field.dispatchEvent('keydown', { key: 'Enter', isComposing: false, keyCode: 229 })
  await expect(page.locator('.home')).toBeVisible()
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(assists).toBe(0)

  // The synthetic regression is not a real IME run; after composition ends a normal Enter still submits once.
  await field.press('Enter')
  await expect(page.locator('.paper.root input.title')).toHaveValue('组合中')
  expect(assists).toBe(1)
})

test('the recent-topics panel separates real entries from the example and keeps its keyboard contract', async ({ page }) => {
  const older = { id: '11111111-1111-4111-8111-111111111111', title: '较早的真实话题', time: 1_000 }
  const newer = {
    id: '22222222-2222-4222-8222-222222222222', time: 2_000,
    title: '较新的真实话题，带一个很长很长的标题用来检查视觉省略与完整可访问名称是否同时保留'
  }
  const assists: string[] = []
  await page.route('**/api/assist', route => { assists.push(route.request().url()); return route.abort() })
  await page.addInitScript(({ a, b }) => {
    localStorage.setItem('gitbrain:recent:' + a.id, JSON.stringify(a))
    localStorage.setItem('gitbrain:recent:' + b.id, JSON.stringify(b))
  }, { a: older, b: newer })
  await page.goto('/')
  const trigger = page.locator('.gb-sidebar-trigger')
  await expect(trigger).toHaveAccessibleName('打开侧边栏')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  const panel = page.locator('#gb-sidebar')
  await expect(panel).toBeVisible()

  const mineSection = panel.locator('section').first()
  await expect(mineSection.locator('h3')).toHaveText('最近话题')
  const rows = mineSection.locator('a')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toHaveAttribute('href', '#' + newer.id)
  await expect(rows.nth(0)).toHaveAttribute('title', newer.title)
  await expect(rows.nth(1)).toContainText(older.title)
  await expect(rows.nth(0)).toContainText('较新的真实话题')
  // Long history is elided visually but keeps the full title/accessible name.
  const ellipsis = await rows.nth(0).locator('.gb-topic-title').evaluate(el => {
    const style = getComputedStyle(el)
    return { overflow: style.textOverflow, hidden: el.scrollWidth > el.clientWidth }
  })
  expect(ellipsis.overflow).toBe('ellipsis')
  expect(ellipsis.hidden).toBe(true)

  const demoSection = panel.locator('.gb-topics-demo')
  await expect(demoSection.locator('h3')).toHaveText('示例文稿')
  await expect(demoSection).not.toContainText(older.title)
  await expect(mineSection).not.toContainText('GitBrain 产品方案')
  await expect(demoSection).toContainText('无需配置模型')
  const demo = page.getByRole('link', { name: '示例文稿：GitBrain 产品方案（无需配置模型）' })
  await expect(demo).toBeVisible()
  await expect(demo).toHaveAttribute('href', '#demo')

  // Tab from the search box enters the history list in time order.
  await panel.getByLabel('搜索历史话题').focus()
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement?.getAttribute('href'))).toBe('#' + newer.id)

  // Escape closes and returns focus to the trigger when focus was inside the panel.
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(trigger).toBeFocused()

  // The adjacent workspace stays usable without dismissing navigation.
  await trigger.click()
  await expect(panel).toBeVisible()
  await page.mouse.click(600,260)
  await expect(panel).toBeVisible()
  await trigger.click()
  await expect(panel).toBeHidden()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')

  // The checkable example title still answers getByText, opens #demo, and never fakes a handoff.
  await trigger.click()
  await page.getByText('GitBrain 产品方案').click()
  await expect(page).toHaveURL(/#demo$/)
  await expect(page.locator('.paper.root input.title')).toHaveValue('GitBrain 产品方案')
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(assists).toHaveLength(0)
})

test('sidebar searches across canvases, preserves drafts and supports direct navigation', async ({page}) => {
  const old='11111111-1111-4111-8111-111111111111'
  const next='22222222-2222-4222-8222-222222222222'
  await page.setViewportSize({width:390,height:760})
  await page.goto('/#'+old)
  const title=page.getByLabel('文稿标题')
  await title.fill('向量索引')
  await page.getByRole('button',{name:'保存',exact:true}).click()
  await expect(page.locator('.save-state')).toHaveText('已保存')
  await page.goto('/#'+next)
  await title.fill('文稿改写')
  const side=page.getByRole('button',{name:'打开侧边栏'})
  const drawer=page.getByRole('complementary',{name:'侧边栏'})
  await expect(drawer).toHaveCount(0)
  await side.click()
  await expect(drawer.locator('[aria-current="page"]')).toHaveText('文稿改写')
  await expect(drawer.getByRole('button',{name:'设置'})).toBeInViewport()
  await expect(drawer.getByRole('button',{name:'知识图谱'})).toBeVisible()
  await drawer.getByLabel('搜索历史话题').fill('向量')
  await expect(drawer.locator('.gb-history a')).toHaveCount(1)
  await drawer.getByRole('link',{name:'向量索引'}).click()
  await page.getByText('继续编辑').click()
  await expect(title).toHaveValue('文稿改写')
  await side.click()
  await drawer.getByRole('link',{name:'向量索引'}).click()
  await page.getByText('保留草稿离开').click()
  await expect(title).toHaveValue('向量索引')
  await side.click()
  await drawer.getByRole('link',{name:'文稿改写'}).click()
  await expect(title).toHaveValue('文稿改写')
  await expect(page.locator('.save-state')).toHaveText('未保存')
})

test('an empty history says so, and the footer example link opens #demo without a handoff', async ({ page }) => {
  const assists: string[] = []
  await page.route('**/api/assist', route => { assists.push(route.request().url()); return route.abort() })
  await page.goto('/')
  const link = page.getByRole('link', { name: '不知道怎么开始？先看示例文稿' })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', '#demo')
  await expect(page.locator('.home main a')).toHaveCount(1)

  await page.getByRole('button', { name: '打开侧边栏' }).click()
  const mine = page.locator('#gb-sidebar section').first()
  await expect(mine).toContainText('还没有自己的话题。')
  await expect(mine.locator('a')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await link.click()
  await expect(page).toHaveURL(/#demo$/)
  await expect(page.locator('.paper.root .prose')).toContainText('用户需求')
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(assists).toHaveLength(0)
})

const viewports = [
  { name: '1440×900', width: 1440, height: 900 },
  { name: '1280×800', width: 1280, height: 800 },
  { name: '1024×768', width: 1024, height: 768 },
  { name: '390×844', width: 390, height: 844 },
  { name: '360×720', width: 360, height: 720 },
  { name: '320×640', width: 320, height: 640 }
]

for (const viewport of viewports) {
  test(`layout ${viewport.name}: no horizontal overflow, fixed wave, growing textarea and reachable controls`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)

    const wave0 = await boxOf(page, '.wave')
    const header0 = await boxOf(page, '.home header')
    const entry0 = await boxOf(page, '.prompt-entry')
    const hintBox = await boxOf(page, '.prompt-hint')
    const footer = await boxOf(page, '.gb-footer')
    expect(viewport.height - footer.y - footer.height).toBeGreaterThanOrEqual(0)
    expect(viewport.height - footer.y - footer.height).toBeLessThanOrEqual(34)
    await expect(page.locator('.gb-footer')).toBeInViewport()
    await expect(page.locator('.gb-footer button')).toHaveText('空白写作')
    await expect(page.locator('.gb-footer a')).toHaveText('看示例画布')
    expect(hintBox.x).toBeGreaterThanOrEqual(0)
    expect(hintBox.x + hintBox.width).toBeLessThanOrEqual(viewport.width + 0.5)
    // The invitation is centred on the reading axis and not clipped even if it wraps.
    expect(Math.abs(hintBox.x + hintBox.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1)
    const hintFit = await page.locator('.prompt-hint').evaluate(el =>
      ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }))
    expect(hintFit.sw).toBeLessThanOrEqual(hintFit.cw + 1)
    expect(hintFit.sh).toBeLessThanOrEqual(hintFit.ch + 1)
    const hintFont = parseFloat(await page.locator('.prompt-hint').evaluate(el => getComputedStyle(el).fontSize))
    if (viewport.width <= 340) expect(hintFont).toBeLessThanOrEqual(22)
    else if (viewport.width <= 760) expect(hintFont).toBeLessThanOrEqual(26)
    expect((await boxOf(page,'.gb-composer')).width).toBe(Math.min(760, viewport.width - 40))
    expect(hintBox.x).toBeCloseTo(entry0.x,1)

    const horizontal = async () => page.evaluate(() => ({
      width: innerWidth,
      doc: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      clipped: (() => {
        const out: string[] = []
        for (const selector of ['.wave', '.prompt-entry', '.gb-controls', '.gb-footer']) {
          const el = document.querySelector(selector)
          if (!el) { out.push(selector + ':missing'); continue }
          const rect = el.getBoundingClientRect()
          if (rect.left < -0.5 || rect.right > innerWidth + 0.5) out.push(selector + ':' + rect.left + '..' + rect.right)
          if (el.scrollWidth > el.clientWidth + 1) out.push(selector + ':clip ' + el.scrollWidth + '>' + el.clientWidth)
        }
        return out
      })()
    }))
    expect(await horizontal()).toMatchObject({ doc: viewport.width, body: viewport.width, clipped: [] })

    // One line, four hard lines and a long wrapped block all grow downward only.
    await page.getByLabel('开启话题').fill('先做 Web 原型')
    const wave1 = await boxOf(page, '.wave')
    const entry1 = await boxOf(page, '.prompt-entry')
    expect(wave1.y).toBeCloseTo(wave0.y, 1)
    expect(header0.y).toBeCloseTo((await boxOf(page, '.home header')).y, 1)
    expect(entry1.x).toBeCloseTo(entry0.x, 1)
    expect(entry1.width).toBeCloseTo(entry0.width, 1)
    expect(entry1.y).toBeCloseTo(entry0.y, 1)
    await expect(page.getByLabel('开启话题')).toHaveCSS('text-align', 'center')
    // Because the input got taller, everything after it moved down; nothing above did.
    expect(entry1.height).toBeGreaterThanOrEqual(entry0.height - 0.5)

    await page.getByLabel('开启话题').fill('第一行\n第二行\n第三行\n第四行')
    const entry4 = await boxOf(page, '.prompt-entry')
    expect((await boxOf(page, '.wave')).y).toBeCloseTo(wave0.y, 1)
    expect(entry4.y).toBeCloseTo(entry0.y, 1)
    expect(entry4.height).toBeGreaterThan(entry1.height)

    const primary = page.getByRole('button', { name: '发送话题', exact: true })
    const secondary = page.getByRole('button', { name: '换行', exact: true })
    await expect(primary).toBeVisible()
    await expect(secondary).toBeVisible()
    for (const button of [primary, secondary]) {
      const box = (await button.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 0.5)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5)
    }

    const lines = Array.from({ length: 18 }, (_, i) => `第 ${i + 1} 行：沿着这句话继续写下去，直到输入区需要内部滚动为止。`)
    await page.getByLabel('开启话题').fill(lines.join('\n'))
    const longEntry = await boxOf(page, '.prompt-entry')
    expect(longEntry.y).toBeCloseTo(entry0.y, 1)
    expect(longEntry.height).toBeLessThanOrEqual(viewport.height * 0.34 + 1)
    expect((await boxOf(page, '.wave')).y).toBeCloseTo(wave0.y, 1)
    const scroll = await page.getByLabel('开启话题').evaluate((el: HTMLTextAreaElement) => ({
      scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, scrollable: el.scrollHeight > el.clientHeight + 1
    }))
    expect(scroll.scrollable).toBe(true)
    expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight)

    const controls = await boxOf(page, '.gb-controls')
    expect(longEntry.y).toBeGreaterThanOrEqual(wave0.y + wave0.height)
    expect(controls.y).toBeGreaterThanOrEqual(longEntry.y + longEntry.height + 10)
    expect((await boxOf(page, '.gb-footer')).y).toBeGreaterThanOrEqual(controls.y + controls.height - 0.5)
    expect(controls.y + controls.height).toBeLessThanOrEqual(viewport.height + 0.5)
    await expect(primary).toBeInViewport()
    await expect(secondary).toBeInViewport()
    expect(await horizontal()).toMatchObject({ doc: viewport.width, body: viewport.width, clipped: [] })

    // The footer link is low hierarchy but still reachable and not clipped.
    await page.getByRole('link', { name: '不知道怎么开始？先看示例文稿' }).scrollIntoViewIfNeeded()
    const footerLink = await boxOf(page, '.gb-example-link')
    expect(footerLink.height).toBeGreaterThanOrEqual(24)
    expect(footerLink.x + footerLink.width).toBeLessThanOrEqual(viewport.width + 0.5)
  })
}

test('UI size 20 grows the prompt, help and buttons on desktop and at 390', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const fonts = async () => page.evaluate(() => {
    const size = (selector: string) => {
      const el = document.querySelector(selector)
      return el ? parseFloat(getComputedStyle(el).fontSize) : 0
    }
    return {
      hint: size('.prompt-hint'), entry: size('.prompt-entry textarea'),
      help: size('.gb-key-send kbd'), footer: size('.gb-footer'), button: size('.gb-button-secondary')
    }
  })
  await page.getByLabel('开启话题').fill('先做 Web 原型')
  const small = await fonts()
  await page.getByLabel('开启话题').fill('')
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await page.getByTitle('设置').click()
  const bigger = page.getByRole('button', { name: '增大界面字号' })
  for (let i = 0; i < 4; i++) await bigger.click()
  await expect(page.locator('.size-control', { hasText: '界面字号' }).locator('output')).toHaveText('20 px')
  await page.getByRole('button', { name: '完成' }).click()
  await expect(page.locator('.prompt-hint')).toBeVisible()
  const largeHint = await fonts()
  expect(largeHint.hint).toBeGreaterThan(small.entry + 3)
  expect(largeHint.hint).toBeGreaterThan(small.hint + 3)
  expect(largeHint.help).toBeGreaterThan(small.help + 1.5)
  expect(largeHint.footer).toBeGreaterThan(small.footer + 1.5)

  await page.getByLabel('开启话题').fill('先做 Web 原型')
  const large = await fonts()
  expect(large.button).toBeGreaterThan(small.button + 2)
  const primary = await boxOf(page, '.gb-button-primary')
  expect(primary.height).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440)
  // The setting persists like any other application display setting.
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('gitbrain:display:1')!)).ui).toBe(20)

  // Same stored UI setting at 390: the prompt still grows.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(page.locator('.prompt-hint')).toBeVisible()
  const narrow = await fonts()
  expect(narrow.hint).toBeGreaterThan(17 + 3)
  const fit = await page.locator('.prompt-hint').evaluate(el => ({
    sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight
  }))
  expect(fit.sw).toBeLessThanOrEqual(fit.cw + 1)
  expect(fit.sh).toBeLessThanOrEqual(fit.ch + 1)
  await page.getByLabel('开启话题').fill('先做 Web 原型')
  await expect(page.getByRole('button', { name: '发送话题', exact: true })).toBeVisible()
  const wideButtons = await page.evaluate(() => [...document.querySelectorAll('.home main button')].map(el => {
    const rect = el.getBoundingClientRect()
    return { left: rect.left, right: rect.right, top: rect.top, height: rect.height }
  }))
  for (const b of wideButtons) {
    expect(b.left).toBeGreaterThanOrEqual(0)
    expect(b.right).toBeLessThanOrEqual(390)
    expect(b.height).toBeGreaterThanOrEqual(44)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('low-height zoom proxies keep both actions and the input inside the first viewport', async ({ page }) => {
  // These are layout proxies for 1440×900 and 1920×1080 at 200% zoom, not a
  // substitute for real browser zoom/text-only enlargement (still unverified).
  for (const viewport of [{ width: 720, height: 450 }, { width: 960, height: 540 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/')
    const field = page.getByLabel('开启话题')
    await field.fill('先做 Web 原型\n再验证真实摘录')
    const entry = await boxOf(page, '.prompt-entry')
    const primary = await boxOf(page, '.gb-button-primary')
    const secondary = await boxOf(page, '.gb-button-secondary')
    for (const box of [entry, primary, secondary]) {
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 0.5)
    }
    expect(primary.height).toBeGreaterThanOrEqual(44)
    expect(secondary.height).toBeGreaterThanOrEqual(44)
    expect(entry.y + entry.height).toBeLessThanOrEqual(primary.y + 0.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
  }

  // At UI 20 the compact layout still leaves both actions visible.
  const settings = await page.context().newPage()
  await settings.setViewportSize({ width: 720, height: 450 })
  await settings.addInitScript(() => localStorage.setItem('gitbrain:display:1', JSON.stringify({ reading: 20, ui: 20 })))
  await settings.goto('/')
  await settings.getByLabel('开启话题').fill('先做 Web 原型\n再验证真实摘录')
  for (const selector of ['.gb-button-primary', '.gb-button-secondary']) {
    const box = await settings.locator(selector).boundingBox()
    expect(box).not.toBeNull()
    expect(box!.y + box!.height).toBeLessThanOrEqual(450.5)
  }
  await settings.close()
})

test('the text-only host shows its model and keeps a draft without intercepting attachments', async ({ page }) => {
  await page.route('**/model', route => route.fulfill({json: {trial: true}}))
  await page.route('**/', async route => {
    const source = await route.fetch()
    await route.fulfill({response: source, body: (await source.text()).replace('<html ', '<html data-dsh="true" ')})
  })
  await page.goto('/')
  await expect(page.locator('.gb-model')).toContainText('预设回答')
  await expect(page.getByLabel('添加附件')).toHaveCount(0)
  await expect(page.getByLabel('语音输入')).toHaveCount(0)
  const field = page.getByLabel('开启话题')
  expect(await field.evaluate(node => {
    const data = new DataTransfer()
    data.items.add(new File(['text'], 'example.txt', {type:'text/plain'}))
    return node.dispatchEvent(new ClipboardEvent('paste', {bubbles:true, cancelable:true, clipboardData:data}))
  })).toBe(true)
  await field.fill('尚未提交的想法')
  await expect(page.locator('.prompt-hint')).toHaveCount(0)
  await page.reload()
  await expect(field).toHaveValue('尚未提交的想法')
  await expect(page.getByRole('button',{name:'去聊天选文'})).toBeVisible()
})

test('dark Web settings remain legible at 390 px with a 20 px UI', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(() => localStorage.setItem('gitbrain:display:1', JSON.stringify({reading:20,ui:20})))
  await page.goto('/')
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await page.getByTitle('设置').click()
  const settings = page.getByRole('dialog', {name:'设置'})
  await expect(settings).toHaveCSS('color','rgb(238, 238, 238)')
  await expect(settings).toHaveCSS('background-color','rgb(34, 34, 34)')
  for (const tab of ['显示设置','模型配置','智能辅助']) {
    await settings.getByRole('button',{name:tab}).click()
    expect(await settings.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
  }
})

test('one sidebar toggle has identical geometry and the workspace reflows beside navigation',async({page})=>{
  for (const width of [1360,1024,820,390]) {
    await page.setViewportSize({width,height:800})
    await page.goto('/')
    const trigger=page.locator('.gb-sidebar-trigger')
    const panel=page.locator('#gb-sidebar')
    const geometry=async()=>[await trigger.boundingBox(),await boxOf(page,'.gb-sidebar-trigger svg')]
    await expect(trigger).toBeVisible()
    const initial=await geometry()
    for (const path of ['/', '/#demo']) {
      if (path!=='/') await page.goto(path)
      const surface=page.locator(path==='/'?'.gb-home':'.board')
      await expect(surface).toBeVisible()
      expect(await geometry()).toEqual(initial)
      await trigger.click()
      await expect(panel).toBeVisible()
      expect(await geometry()).toEqual(initial)
      expect(await panel.evaluate(el=>getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/)
      const rail=await boxOf(page,'#gb-sidebar')
      if (width>=760) {
        const main=await boxOf(page,path==='/'?'.gb-home':'.board')
        expect(main.x).toBeCloseTo(rail.x+rail.width,1)
        expect(main.x+main.width).toBeCloseTo(width,1)
        if (path==='/') {
          const input=await boxOf(page,'.home textarea')
          expect(input.x+input.width/2).toBeCloseTo(main.x+main.width/2,0)
          await page.getByLabel('开启话题').fill('继续使用首页')
          await expect(panel).toBeVisible()
        } else {
          const controls=await boxOf(page,'.actions')
          expect(controls.x+controls.width).toBeLessThanOrEqual(width)
          await expect.poll(async()=> (await boxOf(page,'.paper.root')).width).toBeLessThan(main.width)
        }
      } else {
        expect(rail.width).toBe(width)
        await expect(surface).toBeHidden()
      }
      await trigger.click()
      await expect(surface).toBeVisible()
      if (path!=='/') {
        const switcher=await boxOf(page,'.switch')
        expect(switcher.width).toBeGreaterThan(72)
        expect(switcher.x).toBeGreaterThanOrEqual((await boxOf(page,'.gb-sidebar-trigger')).width)
      }
      expect(await geometry()).toEqual(initial)
    }
  }
})

test('sidebar width follows a drag and survives navigation, resize and reload', async ({page})=>{
  await page.setViewportSize({width:1280,height:830})
  await page.goto('/')
  const toggle=page.locator('.gb-sidebar-trigger')
  await toggle.click()
  const grip=page.getByRole('separator',{name:'调整侧边栏宽度'})
  const rail=page.locator('#gb-sidebar')
  const initial=(await rail.boundingBox())!.width
  const box=(await grip.boundingBox())!
  await page.mouse.move(box.x+4,360)
  await page.mouse.down()
  await page.mouse.move(box.x+84,360,{steps:8})
  await page.mouse.up()
  await expect(rail).toHaveCSS('width',(initial+80)+'px')
  await page.goto('/#demo')
  await expect(page.locator('.board')).toBeVisible()
  expect((await boxOf(page,'.board')).x).toBe(initial+80)
  await grip.press('ArrowLeft')
  await page.reload()
  await toggle.click()
  await expect(rail).toHaveCSS('width',(initial+70)+'px')
  await page.setViewportSize({width:800,height:810})
  await expect(rail).toHaveCSS('width','270px')
  await page.setViewportSize({width:390,height:810})
  await expect(grip).toBeHidden()
  await expect(rail).toHaveCSS('width','390px')
  await page.setViewportSize({width:1280,height:830})
  await expect(rail).toHaveCSS('width',(initial+70)+'px')
  await grip.dblclick()
  await expect(rail).toHaveCSS('width',initial+'px')
})
