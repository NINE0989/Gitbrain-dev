import {test, expect, type Page} from '@playwright/test'
import {pack} from '@gitbrain/bridge'

const PRIVACY = '导入只写入当前浏览器的本地存储，不会自动调用模型。以后你主动续写时，相关段落会交给已配置的模型。'
const LINES = [
  '第一段 **Markdown 字面** 与 <img src=x onerror="alert(1)"> 标签。',
  '',
  '    代码缩进保留：if (a < b) { return "<b>原样</b>" }',
  '',
  '- [ ] **不是任务列表** [链接](https://example.org/path?q=private#frag)',
  '结尾含 emoji 🌿 与 HTML &amp; 字面。',
]
const LITERAL = LINES.join('\n')

async function paste(page: Page, text: string) {
  await page.evaluate(text => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', {
      bubbles: true, cancelable: true, clipboardData: data,
    }))
  }, text)
}

const windows = (raw: string) => raw.replace(/\n/g, '\r\n')
const legacyMac = (raw: string) => raw.replace(/\n/g, '\r')

test('LF, CRLF and lone CR excerpts preview identically and CRLF imports literally into an editable topic', async ({page, context}) => {
  test.setTimeout(60_000)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const assist: string[] = []
  await page.route('**/api/assist', route => {
    assist.push(route.request().url())
    return route.abort()
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const raw = pack({version: 1, title: '会话标题样品', text: LITERAL})
  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  const sentinel = 'GITBRAIN_CANCEL_MUST_NOT_TOUCH_CLIPBOARD'

  for (const variant of [raw, windows(raw), legacyMac(raw)]) {
    await page.evaluate(text => navigator.clipboard.writeText(text), sentinel)
    await field.focus()
    await expect(field).toHaveValue('')
    await paste(page, variant)
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('会话标题', {exact: true})).toBeVisible()
    await expect(dialog.getByText('会话标题样品', {exact: true})).toBeVisible()
    await expect(dialog.locator('blockquote')).toHaveText(LITERAL)
    await expect(dialog.getByText(PRIVACY, {exact: true})).toBeVisible()
    await expect(dialog.locator('blockquote')).toHaveCSS('white-space', 'pre-wrap')
    await expect(dialog.locator('blockquote')).toHaveCSS('overflow-wrap', 'anywhere')
    await expect(dialog.locator('blockquote')).toHaveCSS('overflow-y', 'auto')
    await expect(field).toHaveValue('')
    await dialog.getByRole('button', {name: '取消', exact: true}).click()
    await expect(dialog).toHaveCount(0)
    await expect(field).toHaveValue('')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sentinel)
  }

  await field.focus()
  await paste(page, windows(raw))
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', {name: '导入为新话题', exact: true}).click()
  await expect(page).toHaveURL(/#[0-9a-f-]{36}$/)
  const body = page.locator('.paper.root .prose')
  await expect(body).toContainText('结尾含 emoji 🌿')
  await expect(body.locator('p')).toHaveCount(LINES.length)
  expect(await body.locator('p').evaluateAll(paragraphs => paragraphs.map(p => p.textContent))).toEqual(LINES)
  await expect(page.getByLabel('文稿标题')).toHaveValue('会话标题样品')
  await expect(body).toHaveAttribute('contenteditable', 'true')
  await expect(body.locator('img')).toHaveCount(0)
  await body.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('（导入后可编辑）')
  await expect(body).toContainText('（导入后可编辑）')
  expect(assist).toEqual([])
})

test('32,000 characters import literally while 32,001 is rejected with a visible error', async ({page}) => {
  test.setTimeout(90_000)
  const assist: string[] = []
  await page.route('**/api/assist', route => {
    assist.push(route.request().url())
    return route.abort()
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  const tooLong = '长'.repeat(32_001)
  const atLimit = '长'.repeat(32_000)

  await field.focus()
  // pack() intentionally refuses over-limit input; craft the wire payload so
  // the receiving side's error path is exercised as it would be in the wild.
  const overLimit = 'GitBrain/1\n' + JSON.stringify({version: 1, title: '上限之外', text: tooLong})
  await paste(page, windows(overLimit))
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText('摘录格式或来源无效')
  await expect(dialog.locator('blockquote')).toHaveCount(0)
  await expect(dialog.getByRole('button', {name: '导入为新话题'})).toHaveCount(0)
  await expect(field).toHaveValue('')
  await dialog.getByRole('button', {name: '关闭', exact: true}).click()
  await expect(dialog).toHaveCount(0)

  await field.focus()
  await paste(page, windows(pack({version: 1, title: '上限之内', text: atLimit})))
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('blockquote')).toBeVisible()
  expect(await dialog.locator('blockquote').evaluate(el => el.textContent)).toBe(atLimit)
  await dialog.getByRole('button', {name: '导入为新话题', exact: true}).click()
  await expect(page).toHaveURL(/#[0-9a-f-]{36}$/)
  const body = page.locator('.paper.root .prose')
  await expect.poll(async () => body.evaluate(el => el.textContent?.length ?? 0), {timeout: 30_000}).toBe(32_000)
  expect(await body.evaluate(el => el.textContent)).toBe(atLimit)
  expect(assist).toEqual([])
})

test('ordinary paste enters the textarea; malformed protocol stays contained in the error preview', async ({page, context}) => {
  test.setTimeout(45_000)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const assist: string[] = []
  await page.route('**/api/assist', route => {
    assist.push(route.request().url())
    return route.abort()
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const ordinary = '普通粘贴\n第二行原样进入输入框'
  await page.evaluate(text => navigator.clipboard.writeText(text), ordinary)
  await field.focus()
  await page.keyboard.press('Control+V')
  await expect(field).toHaveValue(/^普通粘贴\r?\n第二行原样进入输入框$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  for (const invalid of [
    'GitBrain/1\n{not-json',
    'GitBrain/1\n' + JSON.stringify({version: 2, title: 'x', text: 'y'}),
  ]) {
    await paste(page, invalid)
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('alert')).toContainText('摘录格式或来源无效')
    await expect(dialog.locator('blockquote')).toHaveCount(0)
    await expect(field).toHaveValue(/^普通粘贴\r?\n第二行原样进入输入框$/)
    await dialog.getByRole('button', {name: '关闭', exact: true}).click()
    await expect(dialog).toHaveCount(0)
  }
  expect(assist).toEqual([])
})

test('failed import keeps the excerpt and copy, shows an alert, and a retry succeeds', async ({page}) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (
      this: IDBObjectStore, value: unknown, key?: IDBValidKey,
    ) {
      const state = window as unknown as {__gbFailNextVersionAdd?: boolean}
      if (this.name === 'versions' && state.__gbFailNextVersionAdd) {
        state.__gbFailNextVersionAdd = false
        throw new DOMException('simulated storage failure', 'QuotaExceededError')
      }
      return Reflect.apply(original, this, key === undefined ? [value] : [value, key]) as IDBRequest<IDBValidKey>
    } as typeof IDBObjectStore.prototype.add
  })
  const assist: string[] = []
  await page.route('**/api/assist', route => {
    assist.push(route.request().url())
    return route.abort()
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const text = '失败后应保留的摘录。\n\n第二段仍可核对。'
  await field.focus()
  await paste(page, windows(pack({version: 1, title: '重试样品', text})))
  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText(PRIVACY, {exact: true})).toBeVisible()

  await page.evaluate(() => {
    const target = window as unknown as {
      __gbFailNextVersionAdd?: boolean
      __gbBusyEvents?: {confirm: string | null; disabled: boolean; ariaBusy: string | null; cancelDisabled: boolean}[]
    }
    target.__gbFailNextVersionAdd = true
    target.__gbBusyEvents = []
    const open = document.querySelector('dialog[open]')!
    const observe = () => {
      const confirm = open.querySelector<HTMLButtonElement>('.gb-review-confirm')
      const cancel = [...open.querySelectorAll<HTMLButtonElement>('button')]
        .find(button => button.textContent === '取消')
      if (!confirm || !cancel) return
      target.__gbBusyEvents!.push({
        confirm: confirm.textContent?.trim() ?? null,
        disabled: confirm.disabled,
        ariaBusy: confirm.getAttribute('aria-busy'),
        cancelDisabled: cancel.disabled,
      })
    }
    observe()
    const observer = new MutationObserver(observe)
    observer.observe(open, {subtree: true, childList: true, characterData: true, attributes: true})
    ;(window as unknown as {__gbBusyObserver?: MutationObserver}).__gbBusyObserver = observer
  })
  await dialog.getByRole('button', {name: '导入为新话题', exact: true}).click()
  await expect(dialog.getByRole('alert')).toContainText('未能导入，请检查本地存储后重试')
  const busyEvents = await page.evaluate(() => {
    const target = window as unknown as {
      __gbBusyEvents: {confirm: string | null; disabled: boolean; ariaBusy: string | null; cancelDisabled: boolean}[]
      __gbBusyObserver?: MutationObserver
    }
    target.__gbBusyObserver?.disconnect()
    return target.__gbBusyEvents
  })
  expect(busyEvents.some(event => event.confirm === '正在导入…' && event.disabled &&
    event.ariaBusy === 'true' && event.cancelDisabled)).toBe(true)
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('blockquote')).toHaveText(text)
  await expect(dialog.getByText('重试样品', {exact: true})).toBeVisible()
  const retry = dialog.getByRole('button', {name: '导入为新话题', exact: true})
  await expect(retry).toBeEnabled()
  await retry.click()
  await expect(page).toHaveURL(/#[0-9a-f-]{36}$/)
  await expect(page.locator('.paper.root .prose')).toContainText('第二段仍可核对。')
  expect(assist).toEqual([])
})

test('CRLF excerpt pasted on an existing canvas creates a new editable node without provider calls', async ({page}) => {
  test.setTimeout(60_000)
  const assist: string[] = []
  await page.route('**/api/assist', route => {
    assist.push(route.request().url())
    return route.abort()
  })
  await page.goto('/#demo')
  const root = page.locator('.paper.root')
  await expect(root.locator('.prose')).toContainText('用户需求')
  const rootBefore = await root.locator('.prose').innerText()
  await expect(page.locator('.paper.child')).toHaveCount(0)
  const text = '来自画布粘贴的摘录。\n\n    缩进第二段仍是字面。'
  await page.getByLabel('文稿标题').focus()
  await paste(page, windows(pack({version: 1, title: '画布摘录', text})))
  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('blockquote')).toHaveText(text)
  await dialog.getByRole('button', {name: '导入为节点', exact: true}).click()
  await expect(page.locator('.paper.child')).toHaveCount(1)
  const child = page.locator('.paper.child')
  await expect(child.locator('.prose')).toContainText('来自画布粘贴的摘录。')
  await expect(child.locator('.prose')).toContainText('缩进第二段仍是字面。')
  await expect(child.getByLabel('文稿标题')).toHaveValue('画布摘录')
  await expect(child.locator('.prose')).toHaveAttribute('contenteditable', 'true')
  expect(await root.locator('.prose').innerText()).toBe(rootBefore)
  await expect(dialog).toHaveCount(0)
  expect(assist).toEqual([])
})

test('cancelling the excerpt review returns focus to the field that opened it', async ({page}) => {
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  const raw = windows(pack({version: 1, title: '焦点归还', text: '关闭预览后，光标应回到输入框。'}))

  for (const how of ['Escape', 'cancel', 'close', 'backdrop']) {
    await field.focus()
    await paste(page, raw)
    await expect(dialog).toBeVisible()
    if (how === 'Escape') await page.keyboard.press('Escape')
    else if (how === 'cancel') await dialog.getByRole('button', {name: '取消', exact: true}).click()
    else if (how === 'close') await dialog.getByRole('button', {name: '关闭', exact: true}).click()
    else await page.mouse.click(8, 8)
    await expect(dialog).toHaveCount(0)
    await expect(field).toBeFocused()
    await expect(field).toHaveValue('')
  }

  // A malformed protocol error keeps the same predictable return path.
  await field.focus()
  await paste(page, 'GitBrain/1\n{not-json')
  await expect(dialog.getByRole('alert')).toContainText('摘录格式或来源无效')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(field).toBeFocused()
})

test('the excerpt review uses the warm paper dialog and skips its fade under reduced motion', async ({page}) => {
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  const raw = pack({version: 1, title: '视觉核对', text: '原文保持字面，封面与首页使用同一套纸墨。'})

  await field.focus()
  await paste(page, raw)
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 254, 251)')
  await expect(dialog.locator('.gb-review-title')).toHaveCSS('color', 'rgb(35, 33, 31)')
  await expect(dialog.locator('.gb-review-excerpt')).toHaveCSS('border-left-color', 'rgb(166, 75, 53)')
  await expect(dialog).toHaveCSS('animation-name', 'gb-review-in')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await page.emulateMedia({reducedMotion: 'reduce'})
  await field.focus()
  await paste(page, raw)
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveCSS('animation-name', 'none')
  await expect(dialog).toHaveCSS('animation-duration', '0s')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(field).toBeFocused()
})

test('a real system-clipboard excerpt opens with actual Control+V, cancels safely, and imports on retry', async ({page, context}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const accepts: string[] = []
  await page.route('**/api/assist', route => {
    accepts.push(route.request().url())
    return route.abort()
  })
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  const dialog = page.getByRole('dialog', {name: '核对摘录'})
  const text = '通过真实系统剪贴板与真实 Ctrl+V 带回的摘录。\n\n第二段保持字面。'
  const raw = pack({version: 1, title: '真实剪贴板回归', text})
  await page.evaluate(value => navigator.clipboard.writeText(value), raw)
  const reopened = await page.evaluate(() => navigator.clipboard.readText())
  // Windows returns CRLF for the LF protocol written above; other systems may
  // keep LF. Either way the clipboard itself is what the browser will paste.
  expect(reopened.replace(/\r\n?/g, '\n')).toBe(raw)

  await field.focus()
  await page.keyboard.press('Control+V')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.gb-review-title')).toHaveText('真实剪贴板回归')
  await expect(dialog.locator('blockquote')).toHaveText(text)
  await expect(field).toHaveValue('')
  await dialog.getByRole('button', {name: '取消', exact: true}).click()
  await expect(dialog).toHaveCount(0)
  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()
  expect(new URL(page.url()).hash).toBe('')

  await page.keyboard.press('Control+V')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', {name: '导入为新话题', exact: true}).click()
  await expect(page).toHaveURL(/#[0-9a-f-]{36}$/)
  const body = page.locator('.paper.root .prose')
  await expect(body).toContainText('通过真实系统剪贴板与真实 Ctrl+V 带回的摘录。')
  await expect(body.locator('p')).toHaveCount(3)
  expect(await body.locator('p').evaluateAll(items => items.map(item => item.textContent))).toEqual(text.split('\n'))
  await expect(page.getByLabel('文稿标题')).toHaveValue('真实剪贴板回归')
  expect(accepts).toEqual([])
})
