// Forced-colors (OS high-contrast) smoke test in the real host with an isolated profile.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const logPath = process.env.DSH_WEB_LOG
if (!logPath) throw new Error('DSH_WEB_LOG is required')
const log = readFileSync(logPath, 'utf8').replaceAll('\0', '')
const match = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)
if (!match) throw new Error('No local authenticated DSH URL found in DSH_WEB_LOG')
const outDir = resolve(process.env.EVIDENCE_DIR || resolve(here, 'evidence'))
mkdirSync(outDir, { recursive: true })
const target = '沸点也会降低。'
const startedAt = new Date().toISOString()
let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({
    viewport: { width: 1360, height: 924 }, colorScheme: 'dark', forcedColors: 'active',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(String(error.message).slice(0, 250)))
  await page.goto(match[0], { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1800)
  const row = page.getByText('水在标准大气压下的沸点是 100 摄氏度。压力降低时，沸点也', { exact: false }).first()
  await row.waitFor({ state: 'visible', timeout: 25_000 })
  await row.click()
  await page.getByText('第二段用于确认：', { exact: false }).first().waitFor({ state: 'visible', timeout: 25_000 })
  await page.waitForTimeout(500)
  await page.evaluate(() => getSelection()?.removeAllRanges())
  await page.evaluate(target => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      if (!node.parentElement?.closest('[data-text-interaction-source]')) continue
      if (!node.data.includes(target)) continue
      node.parentElement.scrollIntoView({ block: 'center' })
      return true
    }
    return false
  }, target)
  await page.waitForTimeout(220)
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
      return { sx: first.left + 0.8, sy: first.top + first.height / 2, ex: last.right - 0.8, ey: last.top + last.height / 2 }
    }
    return null
  }, target)
  await page.mouse.move(point.sx, point.sy)
  await page.mouse.down()
  await page.mouse.move(point.ex, point.ey, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(400)
  await page.locator('[data-gb-capture-pick]').first().click()
  await page.locator('[data-gb-capture-overlay][data-phase="review"]').waitFor({ state: 'visible', timeout: 5000 })
  const info = await page.evaluate(() => {
    const dialog = document.querySelector('[data-gb-capture-overlay]')
    const card = dialog.querySelector('.gbx-card')
    const button = dialog.querySelector('.gbx-btn-primary')
    return {
      forcedColorsActive: matchMedia('(forced-colors: active)').matches,
      matchesModal: dialog.matches(':modal'),
      cardBorder: getComputedStyle(card).borderTopColor,
      cardBorderWidth: getComputedStyle(card).borderTopWidth,
      buttonBorder: getComputedStyle(button).borderTopColor,
      buttonColor: getComputedStyle(button).color,
      buttonBackground: getComputedStyle(button).backgroundColor,
      text: dialog.querySelector('[data-gb-capture-text]')?.textContent,
      headingFocused: document.activeElement?.hasAttribute('data-gb-capture-heading'),
      dialogText: dialog.innerText,
    }
  })
  assert.equal(info.forcedColorsActive, true)
  assert.equal(info.matchesModal, true)
  assert.equal(info.text, target)
  assert.equal(info.headingFocused, true)
  assert.match(info.dialogText, /核对摘录/)
  assert.match(info.dialogText, /取消/)
  assert.match(info.dialogText, /复制摘录/)
  const box = await page.locator('[data-gb-capture-overlay]').boundingBox()
  const left = Math.max(300, Math.floor(box.x - 28))
  const top = Math.max(0, Math.floor(box.y - 56))
  await page.screenshot({
    path: resolve(outDir, '15-dsh-forced-colors.png'),
    clip: { x: left, y: top, width: Math.min(1360, Math.ceil(box.x + box.width + 28)) - left, height: Math.min(924 - top, Math.ceil(box.height + 80)) },
  })
  await page.keyboard.press('Escape')
  await page.locator('[data-gb-capture-overlay]').waitFor({ state: 'detached', timeout: 4000 })
  assert.equal(errors.length, 0)
  const result = {
    schemaVersion: 1,
    suite: 'GitBrain formal DSH bundle — emulated forced-colors high contrast',
    startedAt, finishedAt: new Date().toISOString(),
    runtime: { node: process.version, browser: browser.version(), dsh: '0.3.0-rc.4' },
    pass: true,
    evidenceLevel: 'E3 author-run real host with Playwright forcedColors emulation; native OS high-contrast settings were not changed',
    detail: { ...info, pageErrors: errors, overlayAfterEscape: 0 },
  }
  writeFileSync(resolve(outDir, 'high-contrast-results.json'), JSON.stringify(result, null, 2) + '\n')
  console.log('PASS FORCED-COLORS: dialog remains readable and operable under emulated forced-colors')
} catch (error) {
  writeFileSync(resolve(outDir, 'high-contrast-results.json'), JSON.stringify({ startedAt, pass: false, error: String(error?.message || error).replace(/token=[^\s&]+/g, 'token=[redacted]') }, null, 2) + '\n')
  console.error('VERIFY_FAILED ' + String(error?.message || error).replace(/token=[^\s&]+/g, 'token=[redacted]'))
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
}
