// Real isolated-host verification for the formal bundle.
// Required env: DSH_WEB_LOG (contains the authenticated local DSH URL; never printed).
// Optional env: EVIDENCE_DIR (screenshots + results.json destination).
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const logPath = process.env.DSH_WEB_LOG
if (!logPath) throw new Error('DSH_WEB_LOG is required')
const log = readFileSync(logPath, 'utf8').replaceAll('\0', '')
const urlMatch = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)
if (!urlMatch) throw new Error('No local authenticated DSH URL found in DSH_WEB_LOG')
const dshUrl = urlMatch[0]
const outDir = resolve(process.env.EVIDENCE_DIR || resolve(here, 'evidence'))
mkdirSync(outDir, { recursive: true })
const require = createRequire(import.meta.url)
let playwrightVersion = 'unknown'
try { playwrightVersion = require('playwright/package.json').version } catch {}

const SENTENCE_A = '压力降低时，沸点也会降低。'
const SENTENCE_B = '山上的气压较低，所以水更容易沸腾。'
const SENTENCE_C = '水在标准大气压下的沸点是 100 摄氏度。'
const SECOND = '第二段用于确认：选中一句时只摘录这一句，不把整条回答一起带走。'
const LONG_TEXT = '长文校样：' + '摘录应保留标点、空格与换行，只带走选中的文字和会话标题。'.repeat(30)
const LIMITS = '只复制选中的文字和会话标题；不包含消息位置，不能跳回原消息，也不会改动聊天。'
const SUCCESS_TITLE = '已复制摘录，尚未导入'
const SUCCESS_STEP = '打开 GitBrain，在首页粘贴并核对后导入。想加入已有文稿，请进入那份文稿的画布再粘贴。'
const SUCCESS_NOTE = '聊天内容没有改动。'
const COPY_ERROR = '没有复制成功。请检查系统剪贴板权限后再试。'
const SENTINEL = 'GITBRAIN_DSH_QA_SENTINEL_NOT_A_SELECTION'

const startedAt = new Date().toISOString()
const cases = []
const pageErrors = []
const consoleErrors = []
const contrast = {}
let activeBrowser

function sanitize(value) {
  return String(value)
    .replace(/token=[^\s&"']+/g, 'token=[redacted]')
    .replace(/[A-Za-z]:[\\/]Users[\\/][^\\/\s]+/g, '<user-home>')
    .slice(0, 700)
}

function record(id, name, pass, detail) {
  cases.push({ id, name, pass: !!pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}`)
}

function parseWire(raw) {
  const normalized = raw.replace(/\r\n?/g, '\n')
  const split = normalized.indexOf('\n')
  assert.ok(split > 0, 'protocol must have a header line')
  const header = normalized.slice(0, split)
  assert.equal(header, 'GitBrain/1')
  const payload = JSON.parse(normalized.slice(split + 1))
  return {
    eol: raw.includes('\r\n') ? 'CRLF' : raw.includes('\r') ? 'CR' : 'LF',
    rawStartsWithLfProtocol: raw.startsWith('GitBrain/1\n'),
    rawStartsWithWindowsProtocol: raw.startsWith('GitBrain/1\r\n'),
    keys: Object.keys(payload).sort(),
    payload,
    normalized,
  }
}

function assertWire(raw, text, title) {
  const parsed = parseWire(raw)
  assert.deepEqual(parsed.keys, ['text', 'title', 'version'])
  assert.equal(parsed.payload.version, 1)
  assert.equal(parsed.payload.text, text)
  if (title !== undefined) assert.equal(parsed.payload.title, title)
  assert.equal(parsed.payload.title.length <= 300, true)
  assert.equal(Object.hasOwn(parsed.payload, 'url'), false)
  assert.equal(Object.hasOwn(parsed.payload, 'messageId'), false)
  assert.equal(Object.hasOwn(parsed.payload, 'sessionId'), false)
  return {
    eol: parsed.eol,
    rawStartsWithLfProtocol: parsed.rawStartsWithLfProtocol,
    rawStartsWithWindowsProtocol: parsed.rawStartsWithWindowsProtocol,
    keys: parsed.keys,
    version: parsed.payload.version,
    title: parsed.payload.title,
    text: parsed.payload.text,
  }
}

function watchPage(page, tag) {
  page.on('pageerror', error => pageErrors.push({ page: tag, message: sanitize(error.message) }))
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push({ page: tag, message: sanitize(message.text()) })
  })
}

async function openSession(page, sessionPrefix = '水在标准大气压下的沸点是 100 摄氏度。压力降低时，沸点也') {
  await page.goto(dshUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1600)
  const proceed = page.getByRole('button', { name: '继续', exact: true })
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await proceed.isVisible().catch(() => false)) {
      await proceed.click().catch(() => {})
      await page.waitForTimeout(450)
    } else break
  }
  const row = page.getByText(sessionPrefix, { exact: false }).first()
  await row.waitFor({ state: 'visible', timeout: 25_000 })
  await row.click()
  await page.getByText('第二段用于确认：', { exact: false }).first().waitFor({ state: 'visible', timeout: 25_000 })
  await page.getByText('长文校样：', { exact: false }).first().waitFor({ state: 'visible', timeout: 20_000 })
  await page.waitForTimeout(650)
}

async function dragSelect(page, target) {
  await page.evaluate(() => getSelection()?.removeAllRanges())
  await page.waitForTimeout(90)
  const found = await page.evaluate(target => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      if (!node.parentElement?.closest('[data-text-interaction-source]')) continue
      if (!node.data.includes(target)) continue
      node.parentElement.scrollIntoView({ block: 'center', inline: 'nearest' })
      return true
    }
    return false
  }, target)
  assert.equal(found, true, 'target must be present in a DSH text-interaction source')
  await page.waitForTimeout(240)
  const point = await page.evaluate(target => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      if (!node.parentElement?.closest('[data-text-interaction-source]')) continue
      const offset = node.data.indexOf(target)
      if (offset < 0) continue
      const range = document.createRange()
      range.setStart(node, offset)
      range.setEnd(node, offset + target.length)
      const rects = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0)
      if (!rects.length) continue
      const first = rects[0]
      const last = rects[rects.length - 1]
      return {
        sx: first.left + 0.8, sy: first.top + first.height / 2,
        ex: last.right - 0.8, ey: last.top + last.height / 2,
        lines: rects.length,
      }
    }
    return null
  }, target)
  assert.ok(point, 'target range must have client rects')
  await page.mouse.move(point.sx, point.sy)
  await page.mouse.down()
  await page.mouse.move(point.ex, point.ey, { steps: target.length > 100 ? 24 : 12 })
  await page.mouse.up()
  await page.waitForTimeout(420)
  const selected = await page.evaluate(() => getSelection().toString())
  assert.equal(selected, target, 'real pointer drag must select exactly the target text')
  return { selectedLength: selected.length, lines: point.lines }
}

async function openReview(page, target = SENTENCE_A) {
  const drag = await dragSelect(page, target)
  const pick = page.locator('[data-gb-capture-pick]')
  await pick.first().waitFor({ state: 'visible', timeout: 4000 })
  await pick.first().click()
  await page.locator('[data-gb-capture-overlay][data-phase="review"]').waitFor({ state: 'visible', timeout: 4000 })
  await page.waitForTimeout(120)
  return drag
}

async function waitClosed(page) {
  await page.locator('[data-gb-capture-overlay]').waitFor({ state: 'detached', timeout: 4000 })
  await page.waitForTimeout(180)
}

async function dialogInfo(page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('[data-gb-capture-overlay]')
    if (!dialog) return null
    const query = selector => dialog.querySelector(selector)
    const heading = query('[data-gb-capture-heading]')
    const labelId = dialog.getAttribute('aria-labelledby')
    const label = labelId ? document.getElementById(labelId) : null
    const active = document.activeElement
    const excerpt = query('[data-gb-capture-text]')
    const card = query('.gbx-card')
    return {
      tag: dialog.tagName,
      ariaModal: dialog.getAttribute('aria-modal'),
      ariaBusy: dialog.getAttribute('aria-busy'),
      phase: dialog.getAttribute('data-phase'),
      mode: dialog.getAttribute('data-gb-capture-mode'),
      matchesModal: dialog.matches(':modal'),
      accessibleName: label?.textContent?.trim() ?? null,
      heading: heading?.textContent?.trim() ?? null,
      title: query('[data-gb-capture-title]')?.textContent ?? null,
      text: excerpt?.textContent ?? null,
      textLength: excerpt?.textContent?.length ?? 0,
      excerpt: excerpt ? {
        whiteSpace: getComputedStyle(excerpt).whiteSpace,
        overflowWrap: getComputedStyle(excerpt).overflowWrap,
        overflowY: getComputedStyle(excerpt).overflowY,
        scrollHeight: excerpt.scrollHeight,
        clientHeight: excerpt.clientHeight,
      } : null,
      alert: query('[data-gb-capture-alert]')?.textContent?.trim() ?? null,
      status: query('[role="status"]')?.textContent?.trim() ?? null,
      statusLive: query('[role="status"]')?.getAttribute('aria-live') ?? null,
      dialogText: dialog.innerText,
      buttons: [...dialog.querySelectorAll('button')].map(button => ({
        text: button.innerText.trim(),
        label: button.getAttribute('aria-label'),
        disabled: button.disabled,
        ariaBusy: button.getAttribute('aria-busy'),
        rect: button.getBoundingClientRect().toJSON(),
      })),
      active: active ? {
        tag: active.tagName,
        heading: active.hasAttribute('data-gb-capture-heading'),
        label: active.getAttribute('aria-label'),
        text: active.textContent?.trim().slice(0, 80) ?? '',
        inDialog: dialog.contains(active),
      } : null,
      rect: dialog.getBoundingClientRect().toJSON(),
      cardRect: card.getBoundingClientRect().toJSON(),
      cardRadius: getComputedStyle(card).borderRadius,
      cardBackground: getComputedStyle(card).backgroundImage,
      selection: getSelection().toString(),
      pickCount: document.querySelectorAll('[data-gb-capture-pick]').length,
      barCount: document.querySelectorAll('[data-selection-action-bar]').length,
      overlayCount: document.querySelectorAll('[data-gb-capture-overlay]').length,
      styleCount: document.querySelectorAll('[data-gb-capture-style]').length,
      viewport: { width: innerWidth, height: innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
      dark: document.body.hasAttribute('data-ds-dark-theme'),
    }
  })
}

async function activeInfo(page) {
  return page.evaluate(() => {
    const active = document.activeElement
    const dialog = document.querySelector('[data-gb-capture-overlay]')
    if (!active) return null
    return {
      tag: active.tagName,
      label: active.getAttribute('aria-label'),
      role: active.getAttribute('role'),
      text: active.textContent?.trim().slice(0, 60) ?? '',
      isBody: active === document.body,
      inDialog: !!dialog && dialog.contains(active),
      capture: active.getAttribute('data-gb-capture-heading') !== null ? 'heading'
        : active.hasAttribute('data-gb-capture-text') ? 'excerpt'
          : active.hasAttribute('data-gb-capture-cancel') ? 'cancel'
            : active.hasAttribute('data-gb-capture-copy') ? 'copy'
              : active.hasAttribute('data-gb-capture-close') ? 'close'
                : active.hasAttribute('data-gb-capture-complete') ? 'complete' : null,
    }
  })
}

async function setClipboard(page, text) {
  await page.evaluate(text => navigator.clipboard.writeText(text), text)
}

async function readClipboard(page) {
  return page.evaluate(() => navigator.clipboard.readText())
}

async function measureContrast(page) {
  return page.evaluate(() => {
    const parse = value => {
      let match = value.match(/^rgba?\((.+)\)$/)
      if (match) {
        const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number)
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 }
      }
      match = value.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/)
      if (match) return { r: Number(match[1]) * 255, g: Number(match[2]) * 255, b: Number(match[3]) * 255, a: match[4] ? Number(match[4]) : 1 }
      if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
      return null
    }
    const composite = (front, back) => ({
      r: front.r * front.a + back.r * (1 - front.a),
      g: front.g * front.a + back.g * (1 - front.a),
      b: front.b * front.a + back.b * (1 - front.a),
      a: 1,
    })
    const luminance = color => {
      const channel = value => {
        value /= 255
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b)
    }
    const ratio = (a, b) => {
      const l1 = luminance(a)
      const l2 = luminance(b)
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    }
    const dialog = document.querySelector('[data-gb-capture-overlay]')
    const card = dialog.querySelector('.gbx-card')
    const probe = document.createElement('span')
    card.appendChild(probe)
    probe.style.backgroundColor = 'var(--dsw-alias-bg-layer-2)'
    const layer2 = getComputedStyle(probe).backgroundColor
    probe.style.backgroundColor = 'color-mix(in srgb, var(--dsw-alias-bg-overlay) 24%, var(--dsw-alias-bg-layer-2))'
    const cardTop = getComputedStyle(probe).backgroundColor
    probe.remove()
    const items = []
    const add = (label, element, background) => {
      if (!element) return
      const fg = parse(getComputedStyle(element).color)
      let bg = parse(background)
      if (!fg || !bg) return
      const cardBase = parse(layer2)
      if (bg.a < 1) bg = composite(bg, cardBase)
      const value = ratio(fg, bg)
      items.push({ label, ratio: Number(value.toFixed(2)), min: 4.5, pass: value >= 4.5 })
    }
    add('heading', dialog.querySelector('.gbx-title'), cardTop)
    add('kicker', dialog.querySelector('.gbx-kicker'), cardTop)
    add('fieldLabel', dialog.querySelector('.gbx-label'), cardTop)
    add('sessionTitle', dialog.querySelector('.gbx-session'), cardTop)
    add('excerptText', dialog.querySelector('.gbx-excerpt'), dialog.querySelector('.gbx-excerpt') ? getComputedStyle(dialog.querySelector('.gbx-excerpt')).backgroundColor : layer2)
    add('limits', dialog.querySelector('.gbx-limits'), layer2)
    add('cancelButton', dialog.querySelector('.gbx-btn-secondary'), dialog.querySelector('.gbx-btn-secondary') ? getComputedStyle(dialog.querySelector('.gbx-btn-secondary')).backgroundColor : layer2)
    add('primaryButton', dialog.querySelector('.gbx-btn-primary'), dialog.querySelector('.gbx-btn-primary') ? getComputedStyle(dialog.querySelector('.gbx-btn-primary')).backgroundColor : layer2)
    add('alert', dialog.querySelector('.gbx-alert'), dialog.querySelector('.gbx-alert') ? getComputedStyle(dialog.querySelector('.gbx-alert')).backgroundColor : layer2)
    add('successStep', dialog.querySelector('.gbx-success-step'), layer2)
    add('successNote', dialog.querySelector('.gbx-success-note'), layer2)
    return { items, allPass: items.every(item => item.pass), dark: document.body.hasAttribute('data-ds-dark-theme') }
  })
}

async function shotPill(page, filename) {
  const viewport = page.viewportSize()
  const pick = await page.locator('[data-gb-capture-pick]').first().boundingBox()
  const selectionRect = await page.evaluate(() => {
    const selection = getSelection()
    if (!selection?.rangeCount) return null
    const rect = selection.getRangeAt(0).getBoundingClientRect()
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
  })
  assert.ok(pick && selectionRect)
  const left = Math.max(0, Math.floor(Math.min(pick.x, selectionRect.x) - 36))
  const top = Math.max(0, Math.floor(Math.min(pick.y, selectionRect.y) - 30))
  const right = Math.min(viewport.width, Math.ceil(Math.max(pick.x + pick.width, selectionRect.x + selectionRect.width) + 36))
  const bottom = Math.min(viewport.height, Math.ceil(Math.max(pick.y + pick.height, selectionRect.y + selectionRect.height) + 28))
  await page.screenshot({ path: resolve(outDir, filename), clip: { x: left, y: top, width: right - left, height: bottom - top } })
}

async function shotDialog(page, filename) {
  const viewport = page.viewportSize()
  const box = await page.locator('[data-gb-capture-overlay]').boundingBox()
  assert.ok(box)
  let clip
  if (viewport.width <= 520) {
    const top = Math.max(0, Math.floor(box.y - 20))
    clip = { x: 0, y: top, width: viewport.width, height: Math.min(viewport.height - top, Math.ceil(box.height + 20)) }
  } else {
    const left = Math.max(300, Math.floor(box.x - 28))
    const right = Math.min(viewport.width, Math.ceil(box.x + box.width + 28))
    const top = Math.max(0, Math.floor(box.y - 56))
    clip = { x: left, y: top, width: right - left, height: Math.min(viewport.height - top, Math.ceil(box.height + 80)) }
  }
  await page.screenshot({ path: resolve(outDir, filename), clip })
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  activeBrowser = browser
  const runtime = {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    playwright: playwrightVersion,
    browser: browser.version(),
    dsh: '0.3.0-rc.4',
    mock: '@deepseek-ai/dsh-llm-mock-server@0.3.0-rc.4',
  }
  const darkContext = await browser.newContext({
    viewport: { width: 1360, height: 924 },
    colorScheme: 'dark',
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const page = await darkContext.newPage()
  watchPage(page, 'dsh-dark')
  const mockRequests = []
  page.on('request', request => {
    if (request.url().startsWith('http://127.0.0.1:54734')) mockRequests.push(request.method() + ' ' + new URL(request.url()).pathname)
  })
  await openSession(page)
  const sessionTitle = (await page.title()).replace(/ — DeepSeek Harness$/, '')
  assert.ok(sessionTitle.length > 0)
  const sessionUrl = page.url()
  const backgroundButton = page.locator('button:visible').filter({ hasText: '新会话' }).first()
  const backgroundBox = await backgroundButton.boundingBox()
  assert.ok(backgroundBox)

  // E1-02: real mouse selection brings up the host pill with the pure-text entry.
  const firstDrag = await dragSelect(page, SENTENCE_A)
  const pick = page.locator('[data-gb-capture-pick]')
  await pick.first().waitFor({ state: 'visible', timeout: 4000 })
  const pickInfo = {
    count: await pick.count(),
    text: await pick.first().innerText(),
    visible: await pick.first().isVisible(),
    selected: await page.evaluate(() => getSelection().toString()),
    backgroundButtonNewSession: await backgroundButton.isVisible(),
  }
  assert.equal(pickInfo.text, '摘到 GitBrain')
  assert.equal(pickInfo.selected, SENTENCE_A)
  await shotPill(page, '01-dsh-pill-dark.png')
  record('E1-02', 'real pointer drag exposes pure-text pill entry', true, { ...pickInfo, dragLines: firstDrag.lines })

  // Open the real review dialog by clicking the entry.
  await pick.first().click()
  await page.locator('[data-gb-capture-overlay][data-phase="review"]').waitFor({ state: 'visible', timeout: 4000 })
  await page.waitForTimeout(140)
  const firstOpen = await dialogInfo(page)
  assert.ok(firstOpen)
  assert.equal(await page.getByRole('dialog', { name: '核对摘录' }).count(), 1)
  assert.equal(firstOpen.accessibleName, '核对摘录')
  assert.equal(firstOpen.tag, 'DIALOG')
  assert.equal(firstOpen.ariaModal, 'true')
  assert.equal(firstOpen.matchesModal, true)
  assert.equal(firstOpen.mode, 'modal')
  assert.equal(firstOpen.heading, '核对摘录')
  assert.equal(firstOpen.title, sessionTitle)
  assert.equal(firstOpen.text, SENTENCE_A)
  assert.equal(firstOpen.selection, '')
  assert.equal(firstOpen.pickCount, 0)
  assert.equal(firstOpen.barCount, 0)
  assert.equal(firstOpen.overlayCount, 1)
  assert.equal(firstOpen.active?.heading, true)
  assert.equal(firstOpen.dialogText.includes('会话标题'), true)
  assert.equal(firstOpen.dialogText.includes('选文原文'), true)
  assert.equal(firstOpen.dialogText.includes(LIMITS), true)
  assert.equal(firstOpen.dialogText.includes('http://'), false)
  assert.equal(firstOpen.dialogText.includes('https://'), false)
  assert.equal(firstOpen.dialogText.includes('messageId'), false)
  assert.equal(firstOpen.dialogText.includes('sessionId'), false)
  assert.equal(firstOpen.dialogText.includes('已导入'), false)
  assert.equal(firstOpen.dialogText.includes('已发送'), false)
  assert.equal(firstOpen.buttons.some(button => button.text === '取消' && !button.disabled), true)
  assert.equal(firstOpen.buttons.some(button => button.text === '复制摘录' && !button.disabled), true)
  const cardClose = firstOpen.buttons.find(button => button.label === '关闭')
  assert.ok(cardClose)
  assert.ok(Math.abs(cardClose.rect.width - 44) < 0.5, 'card close hit area must be 44px wide')
  assert.ok(Math.abs(cardClose.rect.height - 44) < 0.5, 'card close hit area must be 44px tall')
  await shotDialog(page, '02-dsh-review-dark.png')
  contrast.darkReview = await measureContrast(page)
  assert.equal(contrast.darkReview.allPass, true, JSON.stringify(contrast.darkReview))
  record('E1-03', 'entry click freezes proof, clears host pill and opens modal review', true, {
    accessibleName: firstOpen.accessibleName, heading: firstOpen.heading, title: firstOpen.title,
    text: firstOpen.text, mode: firstOpen.mode, matchesModal: firstOpen.matchesModal,
    initialFocus: firstOpen.active, pillAfter: firstOpen.pickCount, barAfter: firstOpen.barCount,
    selectionLengthAfter: firstOpen.selection.length, styleTags: firstOpen.styleCount,
    limitsPresent: firstOpen.dialogText.includes(LIMITS),
    cardCloseHitArea: { width: cardClose.rect.width, height: cardClose.rect.height },
  })

  // Focus containment and background hit-testing.
  const focusSequence = [await activeInfo(page)]
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab')
    focusSequence.push(await activeInfo(page))
  }
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Shift+Tab')
    focusSequence.push(await activeInfo(page))
  }
  assert.equal(focusSequence.every(item => item?.inDialog), true)
  assert.equal(focusSequence.some(item => item?.capture === 'copy'), true)
  assert.equal(focusSequence.some(item => item?.isBody), false)
  const hit = await page.evaluate(box => {
    const element = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    const dialog = document.querySelector('[data-gb-capture-overlay]')
    return {
      tag: element?.tagName ?? null,
      insideDialog: !!dialog && !!element && (element === dialog || dialog.contains(element)),
      marker: element?.getAttribute('data-gb-capture-overlay') !== null,
    }
  }, backgroundBox)
  assert.equal(hit.insideDialog, true)
  record('E1-04', 'native modal traps Tab/Shift+Tab and blocks background hit-testing', true, {
    sequence: focusSequence.map(item => ({ tag: item?.tag, capture: item?.capture, label: item?.label, inDialog: item?.inDialog })),
    backgroundButtonCenterHit: hit,
  })

  // Escape cancels without writing clipboard or keeping a snapshot.
  await setClipboard(page, SENTINEL)
  await page.keyboard.press('Escape')
  await waitClosed(page)
  assert.equal(await readClipboard(page), SENTINEL)
  assert.equal(await page.locator('[data-gb-capture-overlay]').count(), 0)
  const focusAfterEscape = await activeInfo(page)
  record('E1-05', 'Escape closes review without touching clipboard or reusing snapshot', true, {
    clipboardUnchanged: true, overlayNodes: 0, focusAfterClose: focusAfterEscape, forcedFocus: false,
  })

  // Cancel button, close button and backdrop each close without clipboard writes.
  const cancelPaths = []
  for (const method of ['cancel-button', 'close-button', 'backdrop']) {
    await setClipboard(page, SENTINEL)
    await openReview(page, method === 'close-button' ? SENTENCE_B : SENTENCE_A)
    const beforeUrl = page.url()
    if (method === 'cancel-button') await page.locator('[data-gb-capture-cancel]').click()
    else if (method === 'close-button') await page.locator('[data-gb-capture-close]').click()
    else await page.mouse.click(320, 220)
    await waitClosed(page)
    const clipboard = await readClipboard(page)
    assert.equal(clipboard, SENTINEL, `${method} must not write clipboard`)
    assert.equal(await page.locator('[data-gb-capture-overlay]').count(), 0)
    assert.equal(page.url(), beforeUrl, `${method} must not navigate or activate the background`)
    cancelPaths.push({ method, clipboardUnchanged: true, overlayNodes: 0, pageUnchanged: true })
  }
  record('E1-06', 'cancel, close and backdrop all abandon the frozen proof without clipboard writes', true, { paths: cancelPaths })

  // Changing the selection before clicking copies only the latest text.
  await dragSelect(page, SENTENCE_A)
  await pick.first().waitFor({ state: 'visible', timeout: 4000 })
  await dragSelect(page, SENTENCE_B)
  await pick.first().click()
  await page.locator('[data-gb-capture-overlay][data-phase="review"]').waitFor({ state: 'visible', timeout: 4000 })
  const changed = await dialogInfo(page)
  assert.equal(changed?.text, SENTENCE_B)
  assert.notEqual(changed?.text, SENTENCE_A)
  await setClipboard(page, SENTINEL)
  await page.locator('[data-gb-capture-cancel]').click()
  await waitClosed(page)
  assert.equal(await readClipboard(page), SENTINEL)
  record('E1-07', 'changed selection opens only the newly selected text; old text is not cached', true, {
    displayedText: changed?.text, previousText: SENTENCE_A, clipboardStillSentinel: true,
  })

  // A dismissed pill cannot be clicked later to recover a selection.
  await setClipboard(page, SENTINEL)
  await dragSelect(page, SENTENCE_A)
  await pick.first().waitFor({ state: 'visible', timeout: 4000 })
  const dismissedBox = await pick.first().boundingBox()
  assert.ok(dismissedBox)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(320)
  assert.equal(await pick.count(), 0)
  await page.mouse.click(dismissedBox.x + dismissedBox.width / 2, dismissedBox.y + dismissedBox.height / 2)
  await page.waitForTimeout(350)
  assert.equal(await page.locator('[data-gb-capture-overlay]').count(), 0)
  assert.equal(await readClipboard(page), SENTINEL)
  record('E1-08', 'dismissed pill and cleared selection never reopen stale content', true, {
    pickCountAfterDismiss: 0, overlayNodesAfterFormerClick: 0, clipboardUnchanged: true,
  })

  // Primary copy success with a real system clipboard write.
  await setClipboard(page, SENTINEL)
  await openReview(page, SENTENCE_A)
  const beforeCopy = await dialogInfo(page)
  assert.equal(beforeCopy?.title, sessionTitle)
  assert.equal(beforeCopy?.text, SENTENCE_A)
  const requestBaseline = mockRequests.length
  const urlBeforeCopy = page.url()
  await page.evaluate(() => {
    window.__gbOrigRead = navigator.clipboard.readText.bind(navigator.clipboard)
    window.__gbOrigWrite = navigator.clipboard.writeText.bind(navigator.clipboard)
    window.__gbClipReads = 0
    window.__gbClipWrites = 0
    Object.defineProperty(navigator.clipboard, 'readText', {
      configurable: true,
      value: async () => { window.__gbClipReads += 1; return window.__gbOrigRead() },
    })
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async text => { window.__gbClipWrites += 1; return window.__gbOrigWrite(text) },
    })
  })
  await page.locator('[data-gb-capture-copy]').click()
  await page.locator('[data-gb-capture-overlay][data-phase="success"]').waitFor({ state: 'visible', timeout: 5000 })
  const rawAfterCopy = await page.evaluate(() => window.__gbOrigRead())
  const clipboardCounts = await page.evaluate(() => ({ reads: window.__gbClipReads, writes: window.__gbClipWrites }))
  const success = await dialogInfo(page)
  const wire = assertWire(rawAfterCopy, SENTENCE_A, sessionTitle)
  assert.equal(success?.heading, SUCCESS_TITLE)
  assert.equal(success?.statusLive, 'polite')
  assert.equal(success?.status, `${SUCCESS_TITLE}。${SUCCESS_STEP}${SUCCESS_NOTE}`)
  assert.equal(success?.dialogText.includes(SUCCESS_STEP), true)
  assert.equal(success?.dialogText.includes(SUCCESS_NOTE), true)
  assert.equal(success?.dialogText.includes('已导入'), false)
  assert.equal(success?.dialogText.includes('已发送'), false)
  assert.equal(success?.dialogText.includes(SENTENCE_A), false, 'success view replaces the proof with next steps')
  assert.equal(clipboardCounts.writes, 1)
  assert.equal(clipboardCounts.reads, 0)
  assert.equal(success?.buttons.some(button => button.text === '完成' && !button.disabled), true)
  await page.waitForTimeout(1600)
  assert.equal(await page.locator('[data-gb-capture-overlay][data-phase="success"]').count(), 1)
  assert.equal(page.url(), urlBeforeCopy)
  assert.equal(mockRequests.length, requestBaseline)
  contrast.darkSuccess = await measureContrast(page)
  assert.equal(contrast.darkSuccess.allPass, true, JSON.stringify(contrast.darkSuccess))
  await shotDialog(page, '04-dsh-success-dark.png')
  record('E1-09', 'copy writes the real system clipboard once, shows success, and never auto-closes or auto-opens', true, {
    protocol: wire, rawClipboardDisplay: JSON.stringify(rawAfterCopy),
    clipboardReadsByPlugin: clipboardCounts.reads, clipboardWrites: clipboardCounts.writes,
    successHeading: success?.heading, statusLive: success?.statusLive, autoClosedAfterMs: 1600,
    dialogNodesAfterMs: 1, pageUrlUnchanged: true, mockModelRequestsDuringInteraction: mockRequests.length - requestBaseline,
  })
  await page.locator('[data-gb-capture-complete]').click()
  await waitClosed(page)
  assert.equal(await page.locator('[data-gb-capture-overlay]').count(), 0)
  assert.equal(await page.locator('[data-gb-capture-style]').count(), 0)
  const focusAfterComplete = await activeInfo(page)
  record('E1-10', 'complete closes the success view and removes all plugin nodes', true, {
    overlayNodes: await page.locator('[data-gb-capture-overlay]').count(),
    styleNodes: await page.locator('[data-gb-capture-style]').count(),
    focusAfterClose: focusAfterComplete,
  })

  // Copying state: delayed promise proves buttons, Escape, backdrop and background clicks are blocked.
  await openSession(page)
  await setClipboard(page, SENTINEL)
  await openReview(page, SENTENCE_A)
  const copyingUrl = page.url()
  await page.evaluate(() => {
    const original = navigator.clipboard.writeText.bind(navigator.clipboard)
    window.__gbBlockOriginal = original
    window.__gbBlockWrites = 0
    window.__gbGate = new Promise(resolve => { window.__gbReleaseClipboard = resolve })
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async text => {
        window.__gbBlockWrites += 1
        await original(text)
        await window.__gbGate
      },
    })
  })
  await page.locator('[data-gb-capture-copy]').click()
  await page.locator('[data-gb-capture-overlay][data-phase="copying"]').waitFor({ state: 'visible', timeout: 4000 })
  await page.waitForTimeout(120)
  const copying = await dialogInfo(page)
  assert.equal(copying?.ariaBusy, 'true')
  assert.equal(copying?.heading, '核对摘录')
  assert.equal(copying?.buttons.find(button => button.text === '正在复制…')?.disabled, true)
  assert.equal(copying?.buttons.find(button => button.text === '正在复制…')?.ariaBusy, 'true')
  assert.equal(copying?.buttons.find(button => button.text === '取消')?.disabled, true)
  assert.equal(copying?.buttons.find(button => button.label === '关闭')?.disabled, true)
  assert.equal(copying?.text, SENTENCE_A)
  await shotDialog(page, '06-dsh-copying-dark.png')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(220)
  assert.equal(await page.locator('[data-gb-capture-overlay][data-phase="copying"]').count(), 1)
  await page.mouse.click(320, 220)
  await page.waitForTimeout(220)
  assert.equal(await page.locator('[data-gb-capture-overlay][data-phase="copying"]').count(), 1)
  await page.mouse.click(backgroundBox.x + backgroundBox.width / 2, backgroundBox.y + backgroundBox.height / 2)
  await page.waitForTimeout(220)
  assert.equal(await page.locator('[data-gb-capture-overlay][data-phase="copying"]').count(), 1)
  assert.equal(page.url(), copyingUrl)
  await page.evaluate(() => {
    const button = document.querySelector('[data-gb-capture-copy]')
    button.click()
    button.click()
  })
  await page.waitForTimeout(100)
  assert.equal(await page.evaluate(() => window.__gbBlockWrites), 1)
  const blockingStates = {
    busyLabel: copying?.buttons.find(button => button.text === '正在复制…')?.text,
    primaryDisabled: copying?.buttons.find(button => button.text === '正在复制…')?.disabled,
    cancelDisabled: copying?.buttons.find(button => button.text === '取消')?.disabled,
    closeDisabled: copying?.buttons.find(button => button.label === '关闭')?.disabled,
    ariaBusy: copying?.ariaBusy,
    escapeKeptOpen: true, backdropClickKeptOpen: true, backgroundClickKeptOpen: true,
    pageUrlUnchanged: true, writeCallsAfterDoubleInvoke: await page.evaluate(() => window.__gbBlockWrites),
  }
  await page.evaluate(() => window.__gbReleaseClipboard())
  await page.locator('[data-gb-capture-overlay][data-phase="success"]').waitFor({ state: 'visible', timeout: 5000 })
  const blockedWire = assertWire(await readClipboard(page), SENTENCE_A, sessionTitle)
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: window.__gbBlockOriginal })
  })
  record('E1-11', 'copying state blocks Escape, backdrop, background and repeated invocation; only resolution enters success', true, {
    ...blockingStates, protocol: blockedWire,
  })
  await page.locator('[data-gb-capture-complete]').click()
  await waitClosed(page)

  // Both clipboard channels fail: visible alert, preserved excerpt, sentinel untouched, retry works.
  await openSession(page)
  await setClipboard(page, SENTINEL)
  await openReview(page, SENTENCE_A)
  await page.evaluate(() => {
    window.__gbFailOrigWrite = navigator.clipboard.writeText
    window.__gbFailOrigExec = Document.prototype.execCommand
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: () => Promise.reject(new DOMException('denied for QA fault injection', 'NotAllowedError')),
    })
    Document.prototype.execCommand = () => false
  })
  await page.locator('[data-gb-capture-copy]').click()
  await page.locator('[data-gb-capture-overlay][data-phase="error"]').waitFor({ state: 'visible', timeout: 5000 })
  const failed = await dialogInfo(page)
  assert.equal(failed?.heading, '核对摘录')
  assert.equal(failed?.alert, COPY_ERROR)
  assert.equal(failed?.text, SENTENCE_A)
  assert.equal(failed?.title, sessionTitle)
  assert.equal(failed?.dialogText.includes(LIMITS), true)
  assert.equal(failed?.dialogText.includes('已复制摘录'), false)
  assert.equal(failed?.buttons.some(button => button.text === '再试一次' && !button.disabled), true)
  assert.equal(failed?.buttons.some(button => button.text === '取消' && !button.disabled), true)
  assert.equal(await readClipboard(page), SENTINEL)
  contrast.darkError = await measureContrast(page)
  assert.equal(contrast.darkError.allPass, true, JSON.stringify(contrast.darkError))
  await shotDialog(page, '05-dsh-error-dark.png')
  record('E1-12', 'both clipboard channels failing keeps excerpt, shows alert and leaves clipboard sentinel untouched', true, {
    alert: failed?.alert, heading: failed?.heading, textPreserved: failed?.text,
    titlePreserved: failed?.title, limitsPreserved: failed?.dialogText.includes(LIMITS),
    retryAndCancelEnabled: true, clipboardUnchanged: true, phase: failed?.phase,
  })
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: window.__gbFailOrigWrite })
    Document.prototype.execCommand = window.__gbFailOrigExec
  })
  await page.locator('[data-gb-capture-copy]').click()
  await page.locator('[data-gb-capture-overlay][data-phase="success"]').waitFor({ state: 'visible', timeout: 5000 })
  const retryWire = assertWire(await readClipboard(page), SENTENCE_A, sessionTitle)
  record('E1-13', 'retry after restoring clipboard access succeeds from the preserved proof', true, {
    protocol: retryWire, heading: (await dialogInfo(page))?.heading,
  })
  await page.locator('[data-gb-capture-complete]').click()
  await waitClosed(page)

  // Async API rejected, native execCommand fallback succeeds and restores focus.
  await openSession(page)
  await setClipboard(page, SENTINEL)
  await openReview(page, SENTENCE_A)
  await page.evaluate(() => {
    window.__gbFallbackOrigWrite = navigator.clipboard.writeText
    window.__gbFallbackOrigExec = Document.prototype.execCommand
    window.__gbExecCalls = 0
    window.__gbExecArgs = []
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: () => Promise.reject(new DOMException('denied for QA fallback injection', 'NotAllowedError')),
    })
    const original = window.__gbFallbackOrigExec
    Document.prototype.execCommand = function (...args) {
      window.__gbExecCalls += 1
      window.__gbExecArgs = args
      return original.apply(this, args)
    }
  })
  await page.locator('[data-gb-capture-copy]').click()
  await page.locator('[data-gb-capture-overlay][data-phase="success"]').waitFor({ state: 'visible', timeout: 5000 })
  const fallbackInfo = await page.evaluate(() => ({ calls: window.__gbExecCalls, args: window.__gbExecArgs }))
  assert.deepEqual(fallbackInfo.args, ['copy'])
  assert.equal(fallbackInfo.calls, 1)
  const fallbackWire = assertWire(await readClipboard(page), SENTENCE_A, sessionTitle)
  const fallbackDialog = await dialogInfo(page)
  assert.equal(fallbackDialog?.heading, SUCCESS_TITLE)
  const fallbackFocus = await activeInfo(page)
  assert.equal(fallbackFocus?.capture, 'heading', 'focus returns to the review heading after success')
  record('E1-14', 'writeText rejection uses the native execCommand fallback and enters success only on true', true, {
    execCommandCalls: fallbackInfo.calls, execCommandArgs: fallbackInfo.args, protocol: fallbackWire,
    heading: fallbackDialog?.heading, focusAfterFallback: fallbackFocus,
  })
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: window.__gbFallbackOrigWrite })
    Document.prototype.execCommand = window.__gbFallbackOrigExec
  })
  await page.locator('[data-gb-capture-complete]').click()
  await waitClosed(page)

  // A context without clipboard permissions records its real behavior (no pre-grant).
  const noGrantContext = await browser.newContext({
    viewport: { width: 1360, height: 924 }, colorScheme: 'dark',
  })
  const noGrantPage = await noGrantContext.newPage()
  watchPage(noGrantPage, 'dsh-no-clipboard-grant')
  await openSession(noGrantPage)
  const permissionBefore = await noGrantPage.evaluate(async () => {
    try { return (await navigator.permissions.query({ name: 'clipboard-write' })).state } catch { return 'query-unavailable' }
  })
  await setClipboard(page, SENTINEL)
  await openReview(noGrantPage, SENTENCE_A)
  await noGrantPage.locator('[data-gb-capture-copy]').click()
  await noGrantPage.waitForFunction(() => {
    const phase = document.querySelector('[data-gb-capture-overlay]')?.getAttribute('data-phase')
    return phase === 'success' || phase === 'error'
  }, null, { timeout: 6000 })
  const noGrantPhase = await noGrantPage.locator('[data-gb-capture-overlay]').getAttribute('data-phase')
  const noGrantDialog = await dialogInfo(noGrantPage)
  const clipboardAfterNoGrant = await readClipboard(page)
  let noGrantProtocol = null
  if (noGrantPhase === 'success') {
    noGrantProtocol = assertWire(clipboardAfterNoGrant, SENTENCE_A, sessionTitle)
  } else {
    assert.equal(noGrantPhase, 'error')
    assert.equal(noGrantDialog?.alert, COPY_ERROR)
    assert.equal(clipboardAfterNoGrant, SENTINEL)
  }
  record('E1-15', 'clipboard behavior without pre-granted permissions is observed and reported truthfully', true, {
    permissionStateBefore: permissionBefore, grantedPermissionsInContext: [],
    outcomePhase: noGrantPhase, alert: noGrantDialog?.alert ?? null,
    protocol: noGrantProtocol, clipboardReadbackFromGrantedContext: noGrantPhase === 'success' ? JSON.parse(clipboardAfterNoGrant.replace(/\r\n?/g, '\n').split('\n').slice(1).join('\n')) : SENTINEL,
    note: 'Headless Edge context had no grantPermissions call; no browser permission prompt is observable by this harness. Real OS-level denial remains covered only by injected failures.',
  })
  await noGrantContext.close()

  // Long excerpt on desktop: exact literal text, scrollable excerpt, real copy.
  await page.setViewportSize({ width: 1360, height: 924 })
  await openSession(page)
  await setClipboard(page, SENTINEL)
  const longDrag = await dragSelect(page, LONG_TEXT)
  await pick.first().waitFor({ state: 'visible', timeout: 4000 })
  await pick.first().click()
  await page.locator('[data-gb-capture-overlay][data-phase="review"]').waitFor({ state: 'visible', timeout: 4000 })
  const longDialog = await dialogInfo(page)
  assert.equal(longDialog?.text, LONG_TEXT)
  assert.equal(longDialog?.excerpt?.whiteSpace, 'pre-wrap')
  assert.equal(longDialog?.excerpt?.overflowWrap, 'anywhere')
  assert.equal(longDialog?.excerpt?.overflowY, 'auto')
  assert.ok((longDialog?.excerpt?.scrollHeight ?? 0) > (longDialog?.excerpt?.clientHeight ?? 0), 'long excerpt must scroll internally')
  await shotDialog(page, '07-dsh-long-dark.png')
  await page.locator('[data-gb-capture-copy]').click()
  await page.locator('[data-gb-capture-overlay][data-phase="success"]').waitFor({ state: 'visible', timeout: 5000 })
  const longWire = assertWire(await readClipboard(page), LONG_TEXT, sessionTitle)
  record('E1-16', 'long multi-line selection is fully previewed in an internal scroller and copied verbatim', true, {
    expectedLength: LONG_TEXT.length, displayedLength: longDialog?.textLength, dragLines: longDrag.lines,
    excerpt: longDialog?.excerpt, wireLength: longWire.text.length, wireTextMatches: true,
  })
  await page.locator('[data-gb-capture-complete]').click()
  await waitClosed(page)

  // 390px narrow host: bottom sheet layout, no overflow, keyboard cancel.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(550)
  await setClipboard(page, SENTINEL)
  await openReview(page, SENTENCE_A)
  const narrow = await dialogInfo(page)
  assert.ok(narrow)
  assert.equal(narrow.title, sessionTitle)
  assert.equal(narrow.text, SENTENCE_A)
  assert.ok(Math.abs(narrow.rect.width - 390) < 1)
  assert.ok(Math.abs(narrow.rect.left) < 1)
  assert.ok(Math.abs(narrow.rect.bottom - 844) < 1)
  assert.ok(narrow.rect.height <= 844 * 0.82 + 1)
  assert.match(narrow.cardRadius, /^20px 20px 0px 0px$/)
  assert.ok(narrow.scrollWidth <= 390)
  assert.equal(narrow.active?.heading, true)
  for (const button of narrow.buttons) {
    assert.ok(button.rect.width >= 44, `button ${button.text || button.label} must be at least 44px wide`)
    assert.ok(button.rect.height >= 44, `button ${button.text || button.label} must be at least 44px tall`)
    assert.ok(button.rect.left >= 0 && button.rect.right <= 390.5)
    assert.ok(button.rect.top >= 0 && button.rect.bottom <= 844.5)
  }
  const excerptMaxHeight = await page.locator('[data-gb-capture-text]').evaluate(element => getComputedStyle(element).maxHeight)
  await shotDialog(page, '08-dsh-narrow-390-dark.png')
  await page.keyboard.press('Escape')
  await waitClosed(page)
  assert.equal(await readClipboard(page), SENTINEL)
  record('E1-17', '390px narrow sheet fits bottom edge, keeps buttons in viewport and cancels safely', true, {
    rect: narrow.rect, cardRect: narrow.cardRect, cardRadius: narrow.cardRadius,
    documentScrollWidth: narrow.scrollWidth, excerptMaxHeight,
    buttons: narrow.buttons.map(button => ({ text: button.text || button.label, rect: button.rect })),
    clipboardUnchanged: true,
  })
  await page.setViewportSize({ width: 1360, height: 924 })
  await page.waitForTimeout(400)

  // Light theme review, contrast and screenshot.
  const lightContext = await browser.newContext({
    viewport: { width: 1360, height: 924 },
    colorScheme: 'light',
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const lightPage = await lightContext.newPage()
  watchPage(lightPage, 'dsh-light')
  await openSession(lightPage)
  assert.equal(await lightPage.evaluate(() => document.body.hasAttribute('data-ds-dark-theme')), false)
  await openReview(lightPage, SENTENCE_A)
  const lightDialog = await dialogInfo(lightPage)
  assert.equal(lightDialog?.dark, false)
  assert.equal(lightDialog?.heading, '核对摘录')
  assert.equal(lightDialog?.text, SENTENCE_A)
  contrast.lightReview = await measureContrast(lightPage)
  assert.equal(contrast.lightReview.dark, false)
  assert.equal(contrast.lightReview.allPass, true, JSON.stringify(contrast.lightReview))
  await shotDialog(lightPage, '03-dsh-review-light.png')
  await setClipboard(lightPage, SENTINEL)
  await lightPage.keyboard.press('Escape')
  await waitClosed(lightPage)
  assert.equal(await readClipboard(lightPage), SENTINEL)
  record('E1-18', 'light theme uses host tokens, meets text contrast and cancels without clipboard writes', true, {
    darkAttribute: lightDialog?.dark, cardBackground: lightDialog?.cardBackground,
    contrast: contrast.lightReview, clipboardUnchanged: true,
  })
  await lightContext.close()

  // 20 repeated open/close cycles leave no overlay nodes.
  await openSession(page)
  const errorsBeforeCycles = pageErrors.length
  const cycleStart = Date.now()
  for (let cycle = 0; cycle < 20; cycle++) {
    await openReview(page, SENTENCE_A)
    await page.keyboard.press('Escape')
    await waitClosed(page)
    assert.equal(await page.locator('[data-gb-capture-overlay]').count(), 0)
  }
  await page.waitForTimeout(250)
  const cycleResidue = await page.evaluate(() => ({
    overlay: document.querySelectorAll('[data-gb-capture-overlay]').length,
    style: document.querySelectorAll('[data-gb-capture-style]').length,
    dialogOpen: document.querySelectorAll('dialog[open]').length,
  }))
  assert.deepEqual(cycleResidue, { overlay: 0, style: 0, dialogOpen: 0 })
  assert.equal(pageErrors.length, errorsBeforeCycles)
  record('E1-19', '20 repeated real open/close cycles leave zero overlay nodes and no page errors', true, {
    cycles: 20, elapsedMs: Date.now() - cycleStart, residue: cycleResidue,
    pageErrorsDuringCycles: pageErrors.length - errorsBeforeCycles,
  })

  // Page reload unmounts the dialog; the next open must come from a new selection click.
  await openReview(page, SENTENCE_A)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1900)
  assert.equal(await page.locator('[data-gb-capture-overlay]').count(), 0)
  assert.equal(await page.locator('[data-gb-capture-style]').count(), 0)
  await openSession(page)
  await openReview(page, SENTENCE_B)
  const reloadDialog = await dialogInfo(page)
  assert.equal(reloadDialog?.text, SENTENCE_B)
  await page.keyboard.press('Escape')
  await waitClosed(page)
  record('E1-20', 'reload unmounts the overlay and the next proof comes only from a fresh selection', true, {
    overlayAfterReload: 0, styleAfterReload: 0, nextDisplayedText: reloadDialog?.text,
  })

  // Console/page exceptions and contrast summary.
  record('E1-21', 'dark, light, narrow, fallback and repeated cycles produce no page errors', pageErrors.length === 0 && consoleErrors.length === 0, {
    pageErrors, consoleErrors, contrast,
  })

  const finishedAt = new Date().toISOString()
  const summary = {
    total: cases.length,
    passed: cases.filter(item => item.pass).length,
    failed: cases.filter(item => !item.pass).length,
  }
  const results = {
    schemaVersion: 1,
    suite: 'GitBrain DSH formal bundle — real isolated host verification (E1)',
    startedAt, finishedAt,
    runtime,
    environment: {
      os: 'Windows',
      dsh: '0.3.0-rc.4',
      mockServer: '@deepseek-ai/dsh-llm-mock-server@0.3.0-rc.4',
      profile: 'gb-capture-qa',
      isolatedHome: '.work/member02/dsh-qa-home',
      dshUrl: 'http://127.0.0.1:54733/',
      mockUrl: 'http://127.0.0.1:54734/v1',
      browser: 'Microsoft Edge (Playwright channel msedge, headless)',
      testData: 'synthetic mock answer only; no real model, no user chat, no paid API',
      clipboardPermissionsForMainContexts: ['clipboard-read', 'clipboard-write'],
      noGrantContext: 'separate context without grantPermissions',
      screenshotPolicy: 'clips include only the conversation-selection/dialog region; no sidebar, environment path, token, or usage counters',
    },
    evidenceLevel: 'E3 author-run real-host + official mock model evidence (not independent review, not real model / real users)',
    summary,
    contrast,
    cases,
    pageErrors,
    consoleErrors,
  }
  writeFileSync(resolve(outDir, 'results.json'), JSON.stringify(results, null, 2) + '\n')
  console.log('SUMMARY=' + JSON.stringify(summary) + ' pageErrors=' + pageErrors.length + ' consoleErrors=' + consoleErrors.length)
  if (summary.failed || pageErrors.length || consoleErrors.length) process.exitCode = 1
}

try {
  await main()
} catch (error) {
  record('FLOW-ERROR', 'verification flow aborted by an exception', false, { message: sanitize(error?.message || error) })
  const summary = { total: cases.length, passed: cases.filter(item => item.pass).length, failed: cases.filter(item => !item.pass).length }
  writeFileSync(resolve(outDir, 'results.json'), JSON.stringify({
    schemaVersion: 1,
    suite: 'GitBrain DSH formal bundle — real isolated host verification (E1)',
    startedAt,
    finishedAt: new Date().toISOString(),
    evidenceLevel: 'E3 author-run real-host + official mock model evidence',
    summary, cases, pageErrors, consoleErrors, contrast,
  }, null, 2) + '\n')
  console.error('VERIFY_FAILED ' + sanitize(error?.message || error))
  process.exitCode = 1
} finally {
  await activeBrowser?.close().catch(() => {})
}
