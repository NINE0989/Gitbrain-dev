// Real cross-end verification: DSH rc.4 selection -> OS clipboard -> actual
// Windows Ctrl+V into the built GitBrain Web preview -> cancel/confirm/import.
// Required env: DSH_WEB_LOG, GITBRAIN_URL. Optional env: EVIDENCE_DIR.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const logPath = process.env.DSH_WEB_LOG
const gitbrainUrl = process.env.GITBRAIN_URL
if (!logPath) throw new Error('DSH_WEB_LOG is required')
if (!gitbrainUrl) throw new Error('GITBRAIN_URL is required')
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
const PRIVACY = '导入只写入当前浏览器的本地存储，不会自动调用模型。以后你主动续写时，相关段落会交给已配置的模型。'
const startedAt = new Date().toISOString()
const cases = []
const pageErrors = []
const consoleErrors = []
const failedResponses = []
const clipboardEvidence = {}
let browser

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

function watch(page, tag) {
  page.on('pageerror', error => pageErrors.push({ page: tag, message: sanitize(error.message) }))
  page.on('console', message => {
    if (message.type() === 'error') {
      const location = message.location()
      consoleErrors.push({
        page: tag,
        message: sanitize(message.text()),
        locationPath: location.url ? new URL(location.url).pathname : null,
      })
    }
  })
  page.on('response', response => {
    if (response.status() >= 400) {
      failedResponses.push({ page: tag, status: response.status(), pathname: new URL(response.url()).pathname })
    }
  })
}

function parseWire(raw) {
  const normalized = raw.replace(/\r\n?/g, '\n')
  const index = normalized.indexOf('\n')
  assert.ok(index > 0, 'wire protocol needs a header line')
  assert.equal(normalized.slice(0, index), 'GitBrain/1')
  const payload = JSON.parse(normalized.slice(index + 1))
  return {
    eol: raw.includes('\r\n') ? 'CRLF' : raw.includes('\r') ? 'CR' : 'LF',
    rawStartsWithWindowsProtocol: raw.startsWith('GitBrain/1\r\n'),
    rawStartsWithLfProtocol: raw.startsWith('GitBrain/1\n'),
    keys: Object.keys(payload).sort(),
    payload,
  }
}

function assertWire(raw, text, title) {
  const parsed = parseWire(raw)
  assert.deepEqual(parsed.keys, ['text', 'title', 'version'])
  assert.equal(parsed.payload.version, 1)
  assert.equal(parsed.payload.text, text)
  assert.equal(parsed.payload.title, title)
  return {
    eol: parsed.eol,
    rawStartsWithWindowsProtocol: parsed.rawStartsWithWindowsProtocol,
    rawStartsWithLfProtocol: parsed.rawStartsWithLfProtocol,
    keys: parsed.keys, version: parsed.payload.version,
    title: parsed.payload.title, text: parsed.payload.text,
  }
}

async function openDshSession(page) {
  await page.goto(dshUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1600)
  const row = page.getByText('水在标准大气压下的沸点是 100 摄氏度。压力降低时，沸点也', { exact: false }).first()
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
  assert.equal(found, true)
  await page.waitForTimeout(240)
  const point = await page.evaluate(target => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      if (!node.parentElement?.closest('[data-text-interaction-source]')) continue
      const index = node.data.indexOf(target)
      if (index < 0) continue
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + target.length)
      const rects = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0)
      if (!rects.length) continue
      const first = rects[0]
      const last = rects[rects.length - 1]
      return { sx: first.left + 0.8, sy: first.top + first.height / 2, ex: last.right - 0.8, ey: last.top + last.height / 2 }
    }
    return null
  }, target)
  assert.ok(point)
  await page.mouse.move(point.sx, point.sy)
  await page.mouse.down()
  await page.mouse.move(point.ex, point.ey, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(420)
  assert.equal(await page.evaluate(() => getSelection().toString()), target)
}

async function copyFromDsh(page, target) {
  await dragSelect(page, target)
  const pick = page.locator('[data-gb-capture-pick]')
  await pick.first().waitFor({ state: 'visible', timeout: 4000 })
  await pick.first().click()
  await page.locator('[data-gb-capture-overlay][data-phase="review"]').waitFor({ state: 'visible', timeout: 4000 })
  const visibleTitle = await page.locator('[data-gb-capture-title]').textContent()
  const visibleText = await page.locator('[data-gb-capture-text]').textContent()
  assert.equal(visibleText, target)
  await page.locator('[data-gb-capture-copy]').click()
  await page.locator('[data-gb-capture-overlay][data-phase="success"]').waitFor({ state: 'visible', timeout: 5000 })
  const raw = await page.evaluate(() => navigator.clipboard.readText())
  const wire = assertWire(raw, target, visibleTitle)
  await page.locator('[data-gb-capture-complete]').click()
  await page.locator('[data-gb-capture-overlay]').waitFor({ state: 'detached', timeout: 4000 })
  return { raw, wire, visibleTitle }
}

async function installPasteProbe(page) {
  await page.evaluate(() => {
    window.__gbPasteEvents = []
    window.addEventListener('paste', event => {
      window.__gbPasteEvents.push(event.clipboardData?.getData('text/plain') ?? '')
    }, true)
  })
}

async function lastPaste(page) {
  return page.evaluate(() => window.__gbPasteEvents.at(-1) ?? null)
}

async function ctrlV(page) {
  await page.keyboard.press('Control+V')
}

async function main() {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const runtime = {
    node: process.version, platform: process.platform, arch: process.arch,
    playwright: playwrightVersion, browser: browser.version(),
    dsh: '0.3.0-rc.4', mock: '@deepseek-ai/dsh-llm-mock-server@0.3.0-rc.4',
  }
  const context = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    colorScheme: 'dark',
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const dsh = await context.newPage()
  watch(dsh, 'dsh')
  await openDshSession(dsh)
  const sessionTitle = (await dsh.title()).replace(/ — DeepSeek Harness$/, '')
  assert.ok(sessionTitle.length > 0)

  const copiedA = await copyFromDsh(dsh, SENTENCE_A)
  assert.equal(copiedA.wire.text, SENTENCE_A)
  assert.equal(copiedA.wire.title, sessionTitle)
  clipboardEvidence.sentenceA = { rawDisplay: JSON.stringify(copiedA.raw), wire: copiedA.wire }
  record('E3-01', 'formal DSH UI writes sentence A to the real OS clipboard', true, {
    clipboard: { eol: copiedA.wire.eol, rawStartsWithWindowsProtocol: copiedA.wire.rawStartsWithWindowsProtocol, keys: copiedA.wire.keys, title: copiedA.wire.title, text: copiedA.wire.text },
    rawClipboardDisplay: JSON.stringify(copiedA.raw),
  })

  const home = await context.newPage()
  watch(home, 'gitbrain-home')
  const assist = []
  home.on('request', request => {
    if (new URL(request.url()).pathname === '/api/assist') assist.push({ page: 'home', method: request.method() })
  })
  await home.goto(gitbrainUrl, { waitUntil: 'load' })
  const field = home.getByLabel('开启话题')
  await field.waitFor({ state: 'visible', timeout: 10000 })
  await installPasteProbe(home)
  assert.equal(await field.inputValue(), '')
  await field.focus()
  await ctrlV(home)
  const preview = home.getByRole('dialog', { name: '核对摘录' })
  await preview.waitFor({ state: 'visible', timeout: 5000 })
  await home.waitForTimeout(240)
  const previewText = await home.locator('dialog[open] blockquote').textContent()
  const previewTitle = await home.locator('dialog[open] h3').textContent()
  const previewDialogText = await preview.innerText()
  const pasteA = await lastPaste(home)
  assert.equal(previewText, SENTENCE_A)
  assert.equal(previewTitle, sessionTitle)
  assert.equal(await field.inputValue(), '')
  assert.equal(await home.evaluate(() => location.hash), '')
  assert.equal(previewDialogText.includes(PRIVACY), true)
  assert.equal(previewDialogText.includes('会话标题'), true)
  assert.equal(previewDialogText.includes('http'), false)
  const warmHome = await preview.evaluate(dialog => ({
    backgroundColor: getComputedStyle(dialog).backgroundColor,
    titleColor: getComputedStyle(dialog.querySelector('.gb-review-title')).color,
    excerptBorder: getComputedStyle(dialog.querySelector('.gb-review-excerpt')).borderLeftColor,
    excerptText: dialog.querySelector('.gb-review-excerpt')?.textContent ?? null,
  }))
  assert.equal(warmHome.backgroundColor, 'rgb(255, 254, 251)')
  assert.equal(warmHome.titleColor, 'rgb(35, 33, 31)')
  assert.equal(warmHome.excerptBorder, 'rgb(166, 75, 53)')
  assert.equal(warmHome.excerptText, SENTENCE_A)
  assert.ok(pasteA)
  assert.equal(pasteA.replace(/\r\n?/g, '\n'), copiedA.raw.replace(/\r\n?/g, '\n'))
  assert.equal(assist.length, 0)
  await home.screenshot({ path: resolve(outDir, '10-gitbrain-preview-home.png'), animations: 'disabled' })
  record('E3-02', 'actual Windows Ctrl+V on GitBrain home populates the real preview from OS clipboard', true, {
    previewTitle, previewText, inputStayedEmpty: true, routeHashStayedEmpty: true,
    privacyCopyPresent: true, pasteEventEol: pasteA.includes('\r\n') ? 'CRLF' : pasteA.includes('\r') ? 'CR' : 'LF',
    pasteEventMatchesClipboardAfterNormalization: true, warmPaperPreview: warmHome, assistRequests: assist.length,
  })

  await preview.getByRole('button', { name: '取消', exact: true }).click()
  await preview.waitFor({ state: 'detached', timeout: 4000 })
  assert.equal(await field.inputValue(), '')
  assert.equal(await home.evaluate(() => location.hash), '')
  assert.equal(assist.length, 0)
  const homeFocusAfterCancel = await home.evaluate(() => ({
    tag: document.activeElement?.tagName ?? null,
    label: document.activeElement?.getAttribute('aria-label') ?? null,
  }))
  assert.deepEqual(homeFocusAfterCancel, { tag: 'TEXTAREA', label: '开启话题' })
  record('E3-03', 'cancelling home preview leaves the real input and route untouched; zero model requests', true, {
    inputValue: '', routeHash: '', focusReturnedToOpeningField: homeFocusAfterCancel, assistRequests: assist.length,
  })

  await field.focus()
  await ctrlV(home)
  await preview.waitFor({ state: 'visible', timeout: 5000 })
  assert.equal(await home.locator('dialog[open] blockquote').textContent(), SENTENCE_A)
  assert.equal(await home.locator('dialog[open] h3').textContent(), sessionTitle)
  await preview.getByRole('button', { name: '导入为新话题', exact: true }).click()
  await home.waitForURL(/#[0-9a-f-]{36}$/, { timeout: 8000 })
  const rootBody = home.locator('.paper.root .prose')
  await rootBody.waitFor({ state: 'visible', timeout: 10000 })
  await rootBody.locator('p').first().waitFor({ state: 'visible', timeout: 8000 })
  assert.equal(await rootBody.textContent(), SENTENCE_A)
  assert.equal(await home.getByLabel('文稿标题').inputValue(), sessionTitle)
  assert.equal(await rootBody.getAttribute('contenteditable'), 'true')
  assert.equal(assist.length, 0)
  await rootBody.click()
  await home.keyboard.press('Control+End')
  await home.keyboard.insertText('（真实 Ctrl+V 导入后可编辑）')
  assert.equal((await rootBody.textContent()).includes('（真实 Ctrl+V 导入后可编辑）'), true)
  assert.equal((await rootBody.textContent()).startsWith(SENTENCE_A), true)
  const homeAfterRoute = new URL(home.url())
  assert.match(homeAfterRoute.hash, /^#[0-9a-f-]{36}$/)
  assert.equal(assist.length, 0)
  await home.screenshot({ path: resolve(outDir, '11-gitbrain-imported-topic.png'), animations: 'disabled' })
  record('E3-04', 'home Ctrl+V then confirm imports a new editable topic literally with zero model requests', true, {
    routeChangedToNewTopicUuid: true, titleMatchesSession: true, bodyMatchedSelectionBeforeEdit: true,
    editableAfterImport: true, appendedTextPersisted: true, assistRequests: assist.length,
  })

  const copiedB = await copyFromDsh(dsh, SENTENCE_B)
  assert.equal(copiedB.wire.text, SENTENCE_B)
  assert.equal(copiedB.wire.title, sessionTitle)
  clipboardEvidence.sentenceB = { rawDisplay: JSON.stringify(copiedB.raw), wire: copiedB.wire }
  record('E3-05', 'formal DSH UI writes a different sentence B to the real OS clipboard', true, {
    clipboard: { eol: copiedB.wire.eol, rawStartsWithWindowsProtocol: copiedB.wire.rawStartsWithWindowsProtocol, keys: copiedB.wire.keys, title: copiedB.wire.title, text: copiedB.wire.text },
    rawClipboardDisplay: JSON.stringify(copiedB.raw),
  })

  const canvas = await context.newPage()
  watch(canvas, 'gitbrain-canvas')
  const canvasAssist = []
  canvas.on('request', request => {
    if (new URL(request.url()).pathname === '/api/assist') canvasAssist.push({ page: 'canvas', method: request.method() })
  })
  await canvas.goto(gitbrainUrl + '/#demo', { waitUntil: 'load' })
  const root = canvas.locator('.paper.root')
  await root.locator('.prose').waitFor({ state: 'visible', timeout: 10000 })
  await root.locator('.prose').getByText('用户需求').waitFor({ state: 'visible', timeout: 8000 })
  const rootBefore = await root.locator('.prose').innerText()
  assert.equal(await canvas.locator('.paper.child').count(), 0)
  await installPasteProbe(canvas)
  const titleField = canvas.getByLabel('文稿标题').first()
  await titleField.focus()
  await ctrlV(canvas)
  const canvasPreview = canvas.getByRole('dialog', { name: '核对摘录' })
  await canvasPreview.waitFor({ state: 'visible', timeout: 5000 })
  await canvas.waitForTimeout(240)
  assert.equal(await canvas.locator('dialog[open] blockquote').textContent(), SENTENCE_B)
  assert.equal(await canvas.locator('dialog[open] h3').textContent(), sessionTitle)
  const canvasWarm = await canvasPreview.evaluate(dialog => ({
    backgroundColor: getComputedStyle(dialog).backgroundColor,
    excerptBorder: getComputedStyle(dialog.querySelector('.gb-review-excerpt')).borderLeftColor,
  }))
  assert.equal(canvasWarm.backgroundColor, 'rgb(255, 254, 251)')
  assert.equal(canvasWarm.excerptBorder, 'rgb(166, 75, 53)')
  const pasteB = await lastPaste(canvas)
  assert.ok(pasteB)
  assert.equal(pasteB.replace(/\r\n?/g, '\n'), copiedB.raw.replace(/\r\n?/g, '\n'))
  assert.equal(canvasAssist.length, 0)
  await canvas.screenshot({ path: resolve(outDir, '12-gitbrain-preview-canvas.png'), animations: 'disabled' })
  record('E3-06', 'actual Ctrl+V on existing /#demo opens preview with the new sentence and session title', true, {
    previewTitle: sessionTitle, previewText: SENTENCE_B,
    pasteEventEol: pasteB.includes('\r\n') ? 'CRLF' : pasteB.includes('\r') ? 'CR' : 'LF',
    warmPaperPreview: canvasWarm, rootChildNodesBeforeCancel: 0, assistRequests: canvasAssist.length,
  })

  await canvasPreview.getByRole('button', { name: '取消', exact: true }).click()
  await canvasPreview.waitFor({ state: 'detached', timeout: 4000 })
  assert.equal(await canvas.locator('.paper.child').count(), 0)
  assert.equal(await root.locator('.prose').innerText(), rootBefore)
  assert.equal(new URL(canvas.url()).hash, '#demo')
  assert.equal(canvasAssist.length, 0)
  const canvasFocusAfterCancel = await canvas.evaluate(() => ({
    tag: document.activeElement?.tagName ?? null,
    label: document.activeElement?.getAttribute('aria-label') ?? null,
  }))
  assert.deepEqual(canvasFocusAfterCancel, { tag: 'INPUT', label: '文稿标题' })
  record('E3-07', 'cancelling canvas preview leaves existing nodes and route unchanged; zero model requests', true, {
    childNodes: 0, rootUnchanged: true, routeHash: '#demo', focusReturnedToOpeningField: canvasFocusAfterCancel, assistRequests: canvasAssist.length,
  })

  await titleField.focus()
  await ctrlV(canvas)
  await canvasPreview.waitFor({ state: 'visible', timeout: 5000 })
  assert.equal(await canvas.locator('dialog[open] blockquote').textContent(), SENTENCE_B)
  await canvasPreview.getByRole('button', { name: '导入为节点', exact: true }).click()
  await canvas.locator('.paper.child').waitFor({ state: 'attached', timeout: 8000 })
  assert.equal(await canvas.locator('.paper.child').count(), 1)
  const child = canvas.locator('.paper.child')
  await child.locator('.prose').waitFor({ state: 'visible', timeout: 10000 })
  await child.locator('.prose').getByText(SENTENCE_B, { exact: true }).waitFor({ state: 'visible', timeout: 8000 })
  const childText = await child.locator('.prose').textContent()
  assert.equal(childText, SENTENCE_B)
  assert.equal(await child.locator('.prose').getAttribute('contenteditable'), 'true')
  assert.equal(await child.getByLabel('文稿标题').inputValue(), sessionTitle)
  assert.equal(await root.locator('.prose').innerText(), rootBefore)
  assert.equal(new URL(canvas.url()).hash, '#demo')
  assert.equal(canvasAssist.length, 0)
  await canvas.screenshot({ path: resolve(outDir, '13-gitbrain-imported-node.png'), animations: 'disabled' })
  record('E3-08', 'confirming on /#demo adds exactly one literal editable node without altering the root or calling a model', true, {
    childNodes: 1, childTitle: sessionTitle, childTextMatchedSelection: true, childEditable: true,
    rootUnchanged: true, routeHash: '#demo', assistRequests: canvasAssist.length,
  })

  const unrelatedConsoleErrors = consoleErrors.filter(entry =>
    entry.message.startsWith('Failed to load resource') && entry.locationPath === '/favicon.ico')
  const applicationConsoleErrors = consoleErrors.filter(entry => !unrelatedConsoleErrors.includes(entry))
  const reducedContext = await browser.newContext({
    viewport: { width: 1360, height: 900 }, reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const reducedPage = await reducedContext.newPage()
  watch(reducedPage, 'gitbrain-reduced-motion')
  const reducedAssist = []
  reducedPage.on('request', request => {
    if (new URL(request.url()).pathname === '/api/assist') reducedAssist.push({ page: 'reduced-home', method: request.method() })
  })
  await reducedPage.goto(gitbrainUrl, { waitUntil: 'load' })
  const reducedField = reducedPage.getByLabel('开启话题')
  await reducedField.waitFor({ state: 'visible', timeout: 10000 })
  await installPasteProbe(reducedPage)
  await reducedPage.evaluate(text => navigator.clipboard.writeText(text), copiedB.raw)
  await reducedField.focus()
  await ctrlV(reducedPage)
  const reducedDialog = reducedPage.getByRole('dialog', { name: '核对摘录' })
  await reducedDialog.waitFor({ state: 'visible', timeout: 5000 })
  const reducedInfo = await reducedDialog.evaluate(dialog => ({
    prefersReducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    animationName: getComputedStyle(dialog).animationName,
    animationDuration: getComputedStyle(dialog).animationDuration,
    backgroundColor: getComputedStyle(dialog).backgroundColor,
    titleColor: getComputedStyle(dialog.querySelector('.gb-review-title')).color,
    excerptBorder: getComputedStyle(dialog.querySelector('.gb-review-excerpt')).borderLeftColor,
    excerptText: dialog.querySelector('.gb-review-excerpt')?.textContent ?? null,
    title: dialog.querySelector('.gb-review-title')?.textContent ?? null,
  }))
  assert.equal(reducedInfo.prefersReducedMotion, true)
  assert.equal(reducedInfo.animationName, 'none')
  assert.equal(reducedInfo.animationDuration, '0s')
  assert.equal(reducedInfo.backgroundColor, 'rgb(255, 254, 251)')
  assert.equal(reducedInfo.excerptText, SENTENCE_B)
  assert.equal(reducedInfo.title, sessionTitle)
  await reducedPage.screenshot({ path: resolve(outDir, '16-gitbrain-preview-reduced.png'), animations: 'disabled' })
  await reducedPage.keyboard.press('Escape')
  await reducedDialog.waitFor({ state: 'detached', timeout: 4000 })
  const reducedFocus = await reducedPage.evaluate(() => ({
    tag: document.activeElement?.tagName ?? null,
    label: document.activeElement?.getAttribute('aria-label') ?? null,
  }))
  assert.deepEqual(reducedFocus, { tag: 'TEXTAREA', label: '开启话题' })
  assert.equal(reducedAssist.length, 0)
  record('E3-09', 'real reduced-motion context skips the warm preview fade, keeps paper style and returns focus', true, {
    ...reducedInfo, focusAfterEscape: reducedFocus, assistRequests: reducedAssist.length,
    note: 'Clipboard content is the exact raw payload copied by the formal DSH UI in E3-05; paste is real Control+V and the preview is the production Web build.',
  })
  await reducedContext.close()

  record('E3-10', 'no page errors or application console errors in the GitBrain cross-end flow (pre-existing favicon 404 recorded separately)', pageErrors.length === 0 && applicationConsoleErrors.length === 0, {
    pageErrors, consoleErrors, applicationConsoleErrors, unrelatedConsoleErrors,
    failedResponses, assistRequests: { home: assist, canvas: canvasAssist },
    note: 'The built preview requests /favicon.ico, which is absent in the baseline (pre-existing 404). It is not caused by the DSH plugin, PasteBridge, /api/assist, or import flow; no application-flow console error occurred.',
  })

  const summary = { total: cases.length, passed: cases.filter(item => item.pass).length, failed: cases.filter(item => !item.pass).length }
  const results = {
    schemaVersion: 1,
    suite: 'GitBrain formal DSH bundle — real cross-end E3 verification (Windows clipboard + Ctrl+V)',
    startedAt, finishedAt: new Date().toISOString(), runtime,
    environment: {
      os: 'Windows', dsh: '0.3.0-rc.4', mockServer: '@deepseek-ai/dsh-llm-mock-server@0.3.0-rc.4',
      profile: 'gb-capture-qa', isolatedHome: '.work/member02/dsh-qa-home',
      dshUrl: 'http://127.0.0.1:54733/', gitbrainUrl: 'http://127.0.0.1:4193/',
      browser: 'Microsoft Edge (Playwright channel msedge, headless)',
      testData: 'synthetic mock answer only; no real model, no user chat, no paid API',
      clipboardPermissions: ['clipboard-read', 'clipboard-write'],
      pasteMethod: 'page.keyboard.press("Control+V") after focusing the real textarea/title input; no synthetic DataTransfer in this suite',
    },
    evidenceLevel: 'E3 author-run real-host + official mock model + real OS clipboard + real Ctrl+V evidence (not independent review)',
    summary, clipboard: clipboardEvidence, cases, pageErrors, consoleErrors, failedResponses,
  }
  writeFileSync(resolve(outDir, 'e3-results.json'), JSON.stringify(results, null, 2) + '\n')
  console.log('SUMMARY=' + JSON.stringify(summary) + ' pageErrors=' + pageErrors.length + ' consoleErrors=' + consoleErrors.length)
  if (summary.failed || pageErrors.length || applicationConsoleErrors.length) process.exitCode = 1
}

try {
  await main()
} catch (error) {
  record('FLOW-ERROR', 'E3 verification flow aborted by an exception', false, { message: sanitize(error?.message || error) })
  writeFileSync(resolve(outDir, 'e3-results.json'), JSON.stringify({
    schemaVersion: 1,
    suite: 'GitBrain formal DSH bundle — real cross-end E3 verification',
    startedAt, finishedAt: new Date().toISOString(),
    evidenceLevel: 'E3 author-run real-host + official mock model + real OS clipboard + real Ctrl+V evidence',
    summary: { total: cases.length, passed: cases.filter(item => item.pass).length, failed: cases.filter(item => !item.pass).length },
    cases, pageErrors, consoleErrors, clipboard: clipboardEvidence,
  }, null, 2) + '\n')
  console.error('VERIFY_FAILED ' + sanitize(error?.message || error))
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
}
