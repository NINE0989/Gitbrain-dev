// Real host boundary check: select >32,000 characters in the overlong synthetic
// session, click the real pill, and verify the visible error without stale UI.
// Required env: DSH_WEB_LOG. Optional env: EVIDENCE_DIR.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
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
const SENTINEL = 'GITBRAIN_OVERLONG_SENTINEL_NOT_WRITTEN'
const EXPECTED = '选中的文字超过 32,000 个字符，请缩短选区后再试。'
const startedAt = new Date().toISOString()
const cases = []
const pageErrors = []
const consoleErrors = []
let browser
const sanitize = value => String(value).replace(/token=[^\s&"']+/g, 'token=[redacted]').slice(0, 600)
function record(id, name, pass, detail) {
  cases.push({ id, name, pass: !!pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}`)
}

try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({
    viewport: { width: 1360, height: 924 }, colorScheme: 'dark',
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const page = await context.newPage()
  page.on('pageerror', error => pageErrors.push(sanitize(error.message)))
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(sanitize(message.text())) })
  await page.goto(dshUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1800)
  const row = page.getByText('超长校样：', { exact: false }).first()
  await row.waitFor({ state: 'visible', timeout: 25_000 })
  await row.click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-text-interaction-source]')]
    .some(element => element.textContent?.includes('超长校样：')), null, { timeout: 25_000 })
  await page.waitForTimeout(800)
  await page.evaluate(sentinel => navigator.clipboard.writeText(sentinel), SENTINEL)

  const selection = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node
    let target = null
    while ((node = walker.nextNode())) {
      if (!node.parentElement?.closest('[data-text-interaction-source]')) continue
      if (node.data.startsWith('超长校样：') && node.data.length > 32_000) {
        target = node
        break
      }
    }
    if (!target) return { found: false }
    target.parentElement.scrollIntoView({ block: 'start', inline: 'nearest' })
    const range = document.createRange()
    range.selectNodeContents(target)
    const current = getSelection()
    current.removeAllRanges()
    current.addRange(range)
    return { found: true, nodeLength: target.data.length, selectedLength: current.toString().length }
  })
  assert.equal(selection.found, true)
  assert.ok(selection.selectedLength > 32_000)
  const pick = page.locator('[data-gb-capture-pick]')
  await pick.first().waitFor({ state: 'visible', timeout: 5000 })
  await pick.first().click()
  const notice = page.locator('[data-gb-capture-notice]')
  await notice.waitFor({ state: 'visible', timeout: 4000 })
  await page.waitForTimeout(150)
  const noticeText = await notice.innerText()
  const noticeRole = await notice.getAttribute('role')
  const noticeRect = await notice.boundingBox()
  const noticeClose = notice.getByRole('button', { name: '关闭提示', exact: true })
  const noticeCloseRect = await noticeClose.boundingBox()
  assert.ok(noticeCloseRect)
  assert.ok(noticeCloseRect.width >= 44, 'notice close hit area must be at least 44px wide')
  assert.ok(noticeCloseRect.height >= 44, 'notice close hit area must be at least 44px tall')
  const overlayCount = await page.locator('[data-gb-capture-overlay]').count()
  const clipboardAfter = await page.evaluate(() => navigator.clipboard.readText())
  const selectedAfter = await page.evaluate(() => getSelection().toString().length)
  assert.ok(noticeText.includes(EXPECTED))
  assert.equal(noticeRole, 'alert')
  assert.equal(overlayCount, 0)
  assert.equal(clipboardAfter, SENTINEL)
  assert.ok(noticeRect && noticeRect.x >= 0 && noticeRect.x + noticeRect.width <= 1360)
  assert.ok(noticeRect.y >= 0 && noticeRect.y + noticeRect.height <= 924)
  assert.ok(selectedAfter > 32_000, 'rejected selection is not silently consumed or truncated')
  const clip = {
    x: Math.max(0, Math.floor(noticeRect.x - 24)),
    y: Math.max(0, Math.floor(noticeRect.y - 24)),
    width: Math.min(1360, Math.ceil(noticeRect.width + 48)),
    height: Math.min(924, Math.ceil(noticeRect.height + 48)),
  }
  clip.width = Math.min(clip.width, 1360 - clip.x)
  clip.height = Math.min(clip.height, 924 - clip.y)
  await page.screenshot({ path: resolve(outDir, '09-dsh-overlong-notice-dark.png'), clip })
  record('E1-22', 'overlong real selection shows a readable bottom error, opens no old proof and does not write clipboard', true, {
    selectionLength: selection.selectedLength,
    noticeRole,
    noticeText,
    noticeRect,
    noticeCloseHitArea: { width: noticeCloseRect.width, height: noticeCloseRect.height },
    overlayCount,
    clipboardUnchanged: true,
    selectionKeptForReshortening: true,
    selectionLengthAfterClick: selectedAfter,
    selectionMethod: 'programmatic DOM Range over a >32,000-character text node produced by the official mock server; the pill and click were real host UI',
  })
  await noticeClose.click()
  await notice.waitFor({ state: 'detached', timeout: 3000 })
  assert.equal(await page.locator('[data-gb-capture-notice]').count(), 0)
  record('E1-23', 'overlong notice can be dismissed and leaves no overlay or notice nodes', true, {
    noticeNodes: await page.locator('[data-gb-capture-notice]').count(),
    overlayNodes: await page.locator('[data-gb-capture-overlay]').count(),
  })
  record('E1-24', 'overlong boundary produces no page or console errors', pageErrors.length === 0 && consoleErrors.length === 0, {
    pageErrors, consoleErrors,
  })
  const summary = { total: cases.length, passed: cases.filter(item => item.pass).length, failed: cases.filter(item => !item.pass).length }
  writeFileSync(resolve(outDir, 'overlong-results.json'), JSON.stringify({
    schemaVersion: 1,
    suite: 'GitBrain formal DSH bundle — real overlong-selection boundary',
    startedAt, finishedAt: new Date().toISOString(),
    runtime: { node: process.version, browser: browser.version(), dsh: '0.3.0-rc.4' },
    evidenceLevel: 'E3 author-run real host with official mock server; selection set with DOM Range over synthetic >32,000-character answer',
    summary, cases, pageErrors, consoleErrors,
  }, null, 2) + '\n')
  console.log('SUMMARY=' + JSON.stringify(summary))
  if (summary.failed || pageErrors.length || consoleErrors.length) process.exitCode = 1
} catch (error) {
  record('FLOW-ERROR', 'overlong verification aborted', false, { message: sanitize(error?.message || error) })
  writeFileSync(resolve(outDir, 'overlong-results.json'), JSON.stringify({ startedAt, cases, pageErrors, consoleErrors }, null, 2) + '\n')
  console.error('VERIFY_FAILED ' + sanitize(error?.message || error))
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
}
