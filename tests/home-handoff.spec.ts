import { test, expect, type Page } from '@playwright/test'
import { pack } from '@gitbrain/bridge'
import { excerptTitle } from '../apps/web/src/features/document/markdown.ts'

type Sample = {
  kind: string
  at: number
  hash: string
  handoff: boolean
  phase: string | null
  home: boolean
  board: boolean
  progress: boolean
  label: string
  title: string
  handoffTitle: string
  handoffBg: string | null
  paperToken: string | null
  statusText: string | null
  handoffTransition: string | null
}
type Probe = { submitAt: number; samples: Sample[]; uuids: number }

/** Record every DOM revision, hash change and animation frame from the first keydown on. */
async function installProbe(page: Page) {
  await page.addInitScript(() => {
    const w = window as any
    w.__submitAt = 0
    w.__samples = []
    w.__uuids = 0
    const original = crypto.randomUUID.bind(crypto)
    crypto.randomUUID = (() => { w.__uuids++; return original() }) as Crypto['randomUUID']
    const snapshot = (kind: string) => {
      const handoff = document.querySelector<HTMLElement>('.gb-handoff')
      const label = document.querySelector('.progress-label')
      const title = document.querySelector<HTMLInputElement>('.paper.root input.title')
      const handoffTitle = document.querySelector('.gb-handoff-title')
      w.__samples.push({
        kind, at: performance.now(), hash: location.hash,
        handoff: !!handoff, phase: handoff?.dataset.phase ?? null,
        home: !!document.querySelector('.home.gb-home'), board: !!document.querySelector('.board'),
        progress: !!label, label: label?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        title: title?.value ?? '', handoffTitle: handoffTitle?.textContent ?? '',
        handoffBg: handoff ? getComputedStyle(handoff).backgroundColor : null,
        paperToken: handoff ? getComputedStyle(handoff).getPropertyValue('--gb-paper').trim() : null,
        statusText: handoff?.querySelector('[role="status"]')?.textContent?.trim() ?? null,
        handoffTransition: handoff ? getComputedStyle(handoff).transitionDuration : null
      })
    }
    w.__snapshot = snapshot
    window.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !w.__submitAt) { w.__submitAt = performance.now(); snapshot('keydown') }
    }, true)
    window.addEventListener('hashchange', () => snapshot('hashchange'))
    const start = () => {
      snapshot('start')
      const observer = new MutationObserver(() => snapshot('mutation'))
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'data-phase'] })
      let frames = 0
      const tick = () => { snapshot('raf'); if (++frames < 3000) requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
    else start()
  })
}

async function readProbe(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const w = window as any
    return { submitAt: w.__submitAt as number, samples: w.__samples as Sample[], uuids: w.__uuids as number }
  })
}

async function markClickSubmit(page: Page) {
  await page.evaluate(() => {
    const w = window as any
    w.__submitAt = performance.now()
    w.__snapshot('click')
  })
}

test('handoff: same-frame T0, real title summary, revealed only after the Board has painted, then removed', async ({ page }) => {
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  const assists: { action?: string; instruction?: string; context?: unknown[] }[] = []
  await page.route('**/api/assist', async route => {
    assists.push(route.request().postDataJSON())
    await blocked
    await route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"初稿内容"}\n{"done":true}\n' }).catch(() => {})
  })
  await installProbe(page)
  await page.goto('/')
  const prompt = '写下一句，起一份可改的稿。这是一句刻意超过三十二个字符的标题，用来验证交接层只显示真实摘要，而不是完整原句。\n第二行会进入生成指令，但不会成为标题'
  const expected = excerptTitle(prompt.trim(), 32)
  expect(expected.length).toBeLessThan(prompt.trim().length)
  const field = page.getByLabel('开启话题')
  await field.fill(prompt)
  try {
    await field.press('Enter')

    // T0 state, still on the very first frame: same paper/wave/brand, the actual
    // title summary, and exactly one short live status that is not aria-hidden.
    await expect(page.locator('.gb-handoff')).toBeVisible()
    await expect(page.locator('.gb-handoff-title')).toHaveText(expected)
    await expect(page.locator('.gb-handoff-title')).not.toHaveText(prompt)
    await expect(page.locator('.gb-handoff [role="status"]')).toHaveText('已收到，正在起稿…')
    await expect(page.locator('.gb-handoff')).not.toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('.gb-handoff-visual')).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('.gb-handoff [role="status"]')).toHaveAttribute('aria-live', 'polite')
    await expect(page.locator('.gb-handoff')).toHaveCSS('pointer-events', 'none')
    await expect(page.locator('.gb-handoff')).toHaveCSS('position', 'absolute')
    await expect(page.locator('.gb-handoff button, .gb-handoff a, .gb-handoff input, .gb-handoff textarea, .gb-handoff select, .gb-handoff [tabindex]')).toHaveCount(0)
    await expect(page.locator('.paper.root input.title')).toHaveValue(expected)
    await expect(page.locator('.progress-label')).toContainText('正在等待回答')
    await expect(page.locator('.gb-handoff')).toHaveCount(0)
    expect(assists).toHaveLength(1)
    expect(assists[0]).toMatchObject({ action: 'start', instruction: prompt.trim(), context: [] })

    const probe = await readProbe(page)
    const after = probe.samples.filter(s => s.at >= probe.submitAt)
    const first = after.find(s => s.handoff)
    expect(first, 'handoff never appeared').toBeTruthy()
    expect(first!.at - probe.submitAt).toBeLessThan(100)
    expect(first!.phase).toBe('holding')
    expect(first!.handoffTitle).toBe(expected)
    expect(after.every(s => !s.handoff || s.handoffTitle === expected)).toBe(true)
    expect(after.every(s => s.title === '' || s.title === expected)).toBe(true)
    // The paper colour is the homepage's, not the Board canvas grey (sampled in-page
    // while the layer was live, so the assertion cannot race the fade-out).
    expect(after.every(s => !s.handoff || s.paperToken?.includes('#f9f9f9'))).toBe(true)
    expect(after.every(s => !s.handoff || s.handoffBg === 'rgb(249, 249, 249)')).toBe(true)

    const reveal = after.find(s => s.phase === 'revealing')
    expect(reveal, 'handoff never entered the fade').toBeTruthy()
    const boardFirst = after.find(s => s.board)
    expect(boardFirst, 'Board never mounted').toBeTruthy()
    expect(reveal!.at).toBeGreaterThanOrEqual(boardFirst!.at)
    // At least one painted frame had the Board underneath while the handoff held.
    const paintedUnder = after.filter(s => s.kind === 'raf' && s.board && s.progress && s.phase === 'holding')
    expect(paintedUnder.length).toBeGreaterThanOrEqual(1)
    expect(paintedUnder.some(s => s.label.includes('正在等待回答'))).toBe(true)

    const gone = after.find(s => s.at > reveal!.at && !s.handoff && s.board)
    expect(gone, 'handoff never went away').toBeTruthy()
    const fade = gone!.at - reveal!.at
    expect(fade).toBeGreaterThanOrEqual(140)
    // CSS asks for 180ms and the sheet is removed at 190ms; the upper bound only
    // tolerates a loaded machine delaying the timer / the probe's frame.
    expect(fade).toBeLessThan(1000)
    // No unreadable frame between submission and the Board taking over.
    const gaps = after.filter(s => s.kind === 'raf' && s.at >= first!.at && s.at <= reveal!.at && !s.handoff && !s.home && !s.board)
    expect(gaps).toEqual([])
    // One submitted topic, one model call.
    expect(probe.uuids).toBe(1)
    expect(new URL(page.url()).hash).toMatch(/^#[a-f0-9-]{36}$/)
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gitbrain:recent:')).length)).toBe(1)
  } finally {
    release()
  }
})

test('repeated Enter in the same tick and at 50/150/400ms, including key repeat, creates one topic and one assist call', async ({ page }) => {
  const assists: unknown[] = []
  await page.route('**/api/assist', route => {
    assists.push(route.request().postDataJSON())
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"只写一次"}\n{"done":true}\n' })
  })
  await installProbe(page)
  await page.goto('/')
  await page.getByLabel('开启话题').fill('重复提交只应起一份稿')
  // Same tick: three ordinary Enters, then a held key's repeated keydowns.
  // Later presses at +50/+150/+400ms model an impatient second/third/fourth tap.
  await page.evaluate(async () => {
    const el = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="开启话题"]')!
    const fire = (repeat = false) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat }))
    fire(); fire(); fire()
    for (let i = 0; i < 8; i++) fire(true)
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
    await wait(50); fire()
    await wait(100); fire()
    await wait(250); fire()
  })
  await expect(page.locator('.paper.root input.title')).toHaveValue('重复提交只应起一份稿')
  await expect(page.locator('.paper.root .prose')).toContainText('只写一次')
  await page.waitForTimeout(500)
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(assists).toHaveLength(1)
  const probe = await readProbe(page)
  expect(probe.uuids).toBe(1)
  expect(new URL(page.url()).hash).toMatch(/^#[a-f0-9-]{36}$/)
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gitbrain:recent:')).length)).toBe(1)
})

test('rapid native clicks on 发送话题 (double/triple click) create one topic and one assist call', async ({ page }) => {
  const assists: unknown[] = []
  await page.route('**/api/assist', route => {
    assists.push(route.request().postDataJSON())
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"按钮只写一次"}\n{"done":true}\n' })
  })
  await installProbe(page)
  await page.goto('/')
  await page.getByLabel('开启话题').fill('连点也只起一份稿')
  await markClickSubmit(page)
  await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('.gb-button-primary')!
    for (let i = 0; i < 5; i++) button.click()
  })
  await expect(page.locator('.paper.root input.title')).toHaveValue('连点也只起一份稿')
  await expect(page.locator('.paper.root .prose')).toContainText('按钮只写一次')
  await page.waitForTimeout(500)
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(assists).toHaveLength(1)
  const probe = await readProbe(page)
  expect(probe.uuids).toBe(1)
  expect(probe.samples.some(s => s.handoff && s.phase === 'holding')).toBe(true)
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gitbrain:recent:')).length)).toBe(1)
})

test('returning home allows a fresh submit and starts a new handoff (no replay of any entrance)', async ({ page }) => {
  const assists: unknown[] = []
  await page.route('**/api/assist', route => {
    assists.push(route.request().postDataJSON())
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"内容"}\n{"done":true}\n' })
  })
  await installProbe(page)
  await page.goto('/')
  const field = page.getByLabel('开启话题')
  await field.fill('第一个话题')
  await field.press('Enter')
  await expect(page.locator('.paper.root input.title')).toHaveValue('第一个话题')
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await page.getByTitle('返回首页').click()
  await page.getByText('保留草稿离开').click()
  await expect(page.getByLabel('开启话题')).toBeFocused()
  await expect(page.locator('.home.gb-home canvas.wave')).toBeVisible()
  // No entrance animation is added on a return: the page and wave sit in their final state.
  const entrance = await page.evaluate(() => ['.home.gb-home', '.home.gb-home .wave', '.prompt-hint']
    .map(selector => getComputedStyle(document.querySelector(selector)!).animationName))
  expect(entrance).toEqual(['none', 'none', 'none'])
  await page.getByLabel('开启话题').fill('第二个话题')
  await page.getByLabel('开启话题').press('Enter')
  await expect(page.locator('.paper.root input.title')).toHaveValue('第二个话题')
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  await expect(page.locator('.paper.root .prose')).toContainText('内容')
  expect(assists).toHaveLength(2)
  const probe = await readProbe(page)
  expect(probe.uuids).toBe(2)
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gitbrain:recent:')).length)).toBe(2)
})

test('a failed local open clears the handoff at once, leaves the alert uncovered, and unlocks a retry', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any
    w.__failId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    w.__uuidCalls = 0
    const uuid = crypto.randomUUID.bind(crypto)
    crypto.randomUUID = (() => {
      w.__uuidCalls++
      // The first topic opens an existing database that is missing the history
      // store: a storage failure, not a script error or a rejected model call.
      return w.__uuidCalls === 1 ? w.__failId : uuid()
    }) as Crypto['randomUUID']
  })
  const assists: unknown[] = []
  await page.route('**/api/assist', route => {
    assists.push(route.request().postDataJSON())
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"恢复后的初稿"}\n{"done":true}\n' })
  })
  await installProbe(page)
  await page.goto('/')
  await page.evaluate(async () => {
    const w = window as any
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('gitbrain-topic-' + w.__failId, 1)
      request.onsuccess = () => { request.result.close(); resolve() }
      request.onerror = () => reject(request.error)
    })
  })
  await page.getByLabel('开启话题').fill('这次打不开')
  await page.getByLabel('开启话题').press('Enter')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('无法打开本地文稿')
  await expect(alert).toBeVisible()
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(assists).toHaveLength(0)
  // The alert sits above the Board position and is not covered by a full-screen sheet.
  const covered = await page.evaluate(() => {
    const el = document.querySelector('[role="alert"]')!
    const rect = el.getBoundingClientRect()
    const top = document.elementFromPoint(rect.left + Math.min(30, rect.width / 2), rect.top + rect.height / 2)
    return { top: top?.tagName ?? null, inside: !!top && (top === el || el.contains(top)) }
  })
  expect(covered.inside).toBe(true)

  await alert.getByRole('link', { name: '返回首页' }).click()
  await expect(page.getByLabel('开启话题')).toBeFocused()
  await page.getByLabel('开启话题').fill('第二次可以打开')
  await page.getByLabel('开启话题').press('Enter')
  await expect(page.locator('.paper.root input.title')).toHaveValue('第二次可以打开')
  await expect(page.locator('.paper.root .prose')).toContainText('恢复后的初稿')
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  const probe = await readProbe(page)
  expect(probe.samples.some(s => s.handoff && s.phase === 'holding')).toBe(true)
  expect(assists).toHaveLength(1)
})

test('a stream error surfaces its own alert; the handoff never covers it', async ({ page }) => {
  await page.route('**/api/assist', route => route.fulfill({
    contentType: 'application/x-ndjson', body: '{"delta":"已经收到"}\n{"error":"回答中断"}\n'
  }))
  await page.goto('/')
  await page.getByLabel('开启话题').fill('流中断也不能被盖住')
  await page.getByLabel('开启话题').press('Enter')
  await expect(page.getByRole('alert')).toContainText('回答中断')
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  await expect(page.getByLabel('文稿正文')).toContainText('已经收到')
  await expect(page.getByLabel('文稿正文')).toBeEditable()
  await expect(page.getByLabel('继续话题')).toHaveValue('流中断也不能被盖住')
})

test('reduced motion: the holding state is visible immediately and the sheet disappears without a fade once the Board is ready', async ({ page }) => {
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/assist', async route => {
    await blocked
    await route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"好"}\n{"done":true}\n' }).catch(() => {})
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await installProbe(page)
  await page.goto('/')
  const artwork = page.locator('.home.gb-home canvas.wave')
  await expect(artwork).toBeVisible()
  const pixels = () => artwork.evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL())
  const still = await pixels()
  await page.waitForTimeout(160)
  expect(await pixels() === still).toBeTruthy()
  await expect(page.locator('.prompt-hint')).toBeVisible()
  await page.getByLabel('开启话题').fill('安静地交接')
  try {
    await page.getByLabel('开启话题').press('Enter')
    await expect(page.locator('.progress-label')).toContainText('正在等待回答')
    await expect(page.locator('.gb-handoff')).toHaveCount(0)
    const probe = await readProbe(page)
    const after = probe.samples.filter(s => s.at >= probe.submitAt)
    const first = after.find(s => s.handoff)
    expect(first).toBeTruthy()
    expect(first!.phase).toBe('holding')
    expect(first!.at - probe.submitAt).toBeLessThan(100)
    const holding = after.filter(s => s.handoff && s.phase === 'holding')
    expect(holding.length).toBeGreaterThanOrEqual(1)
    // The live text and the no-transition branch were sampled while the sheet existed.
    expect(holding.every(s => s.statusText === '已收到，正在起稿…')).toBe(true)
    expect(holding.every(s => s.handoffTransition === '0s')).toBe(true)
    // No revealing / is-leaving phase: after the Board painted, the sheet is just gone.
    expect(after.some(s => s.phase === 'revealing')).toBe(false)
    const boardFirst = after.find(s => s.board)
    expect(boardFirst).toBeTruthy()
  } finally {
    release()
  }
})

test('the handoff never blocks the Board underneath: stop is hit-testable and clickable while it is up', async ({ page }) => {
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/assist', async route => {
    await blocked
    await route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"不应写入"}\n{"done":true}\n' }).catch(() => {})
  })
  await page.goto('/')
  await page.getByLabel('开启话题').fill('中途停止')
  try {
    await page.getByLabel('开启话题').press('Enter')
    const stop = page.getByLabel('停止写入')
    await expect(stop).toBeVisible()
    const handle = await page.waitForFunction(() => {
      const layer = document.querySelector<HTMLElement>('.gb-handoff')
      const button = document.querySelector<HTMLElement>('.compose .stop')
      if (!layer || !button) return null
      const rect = button.getBoundingClientRect()
      const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return {
        phase: layer.dataset.phase ?? null,
        pointerEvents: getComputedStyle(layer).pointerEvents,
        hitsStop: !!top && (top === button || !!top.closest('.stop'))
      }
    })
    const hit = await handle.jsonValue() as { phase: string; pointerEvents: string; hitsStop: boolean }
    expect(hit.pointerEvents).toBe('none')
    expect(hit.hitsStop).toBe(true)
    await stop.click()
    await expect(page.locator('.progress')).toHaveCount(0)
    await expect(page.locator('.progress-label')).toHaveCount(0)
    await expect(page.locator('.gb-handoff')).toHaveCount(0)
  } finally {
    release()
  }
})

test('importing an excerpt opens a topic without the drafting handoff and without a model call', async ({ page }) => {
  let assists = 0
  await page.route('**/api/assist', route => { assists++; return route.abort() })
  await installProbe(page)
  await page.goto('/')
  const raw = pack({ version: 1, title: '摘录标题', text: '摘录正文第一行\n第二行' })
  await page.getByLabel('开启话题').focus()
  await page.evaluate(text => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
  }, raw)
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByText('导入为新话题').click()
  await expect(page.locator('.paper.root .prose')).toContainText('摘录正文第一行')
  await page.waitForTimeout(300)
  const probe = await readProbe(page)
  expect(probe.samples.some(s => s.handoff)).toBe(false)
  expect(assists).toBe(0)
})

test('waiting and retry keep their old Board behaviour underneath the handoff', async ({ page }) => {
  let count = 0
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/assist', async route => {
    if (++count === 1) {
      await blocked
      return route.fulfill({ status: 502, json: { error: '连接模型服务超时，请检查网络和代理后重试。' } }).catch(() => {})
    }
    return route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"重试成功"}\n{"done":true}\n' })
  })
  await page.goto('/')
  await page.getByLabel('开启话题').fill('写作测试')
  await page.getByLabel('开启话题').press('Enter')
  try {
    await expect(page.locator('.progress-label')).toHaveText('正在等待回答')
    await expect(page.locator('.skeleton span')).toHaveCount(3)
    await expect(page.locator('.skeleton')).toBeInViewport()
    await expect(page.locator('.gb-handoff')).toHaveCount(0)
  } finally { release() }
  await expect(page.getByRole('alert')).toContainText('超时')
  await expect(page.locator('.progress')).toHaveCount(0)
  await expect(page.getByLabel('继续话题')).toHaveValue('写作测试')
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.getByLabel('文稿正文')).toContainText('重试成功')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.gb-handoff')).toHaveCount(0)
  expect(count).toBe(2)
})
