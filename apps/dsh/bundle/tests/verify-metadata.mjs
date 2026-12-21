// Real Plugin Manager display check: title, description, icon, detail image and running row.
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
const match = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)
if (!match) throw new Error('No local authenticated DSH URL found in DSH_WEB_LOG')
const outDir = resolve(process.env.EVIDENCE_DIR || resolve(here, 'evidence'))
mkdirSync(outDir, { recursive: true })
const startedAt = new Date().toISOString()
const cases = []
const pageErrors = []
const consoleErrors = []
let browser
const sanitize = value => String(value).replace(/token=[^\s&"']+/g, 'token=[redacted]').slice(0, 600)
const record = (id, name, pass, detail) => {
  cases.push({ id, name, pass: !!pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}`)
}
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1360, height: 924 }, colorScheme: 'dark' })
  const page = await context.newPage()
  page.on('pageerror', error => pageErrors.push(sanitize(error.message)))
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(sanitize(message.text())) })
  await page.goto(match[0], { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2000)
  await page.getByText('插件', { exact: true }).first().click()
  await page.waitForTimeout(5000)
  await page.getByText('GitBrain 摘录', { exact: true }).first().waitFor({ state: 'visible', timeout: 15000 })
  const listRow = page.getByText('GitBrain 摘录', { exact: true }).first()
  const listText = (await page.locator('body').innerText()).replace(/\u00a0/g, ' ')
  const descriptionLine = listText.split('\n').map(line => line.trim()).find(line =>
    line.startsWith('在 DSH 聊天中选中文字并点“摘到 GitBrain”')) ?? ''
  assert.match(listText, /GitBrain 摘录/)
  assert.match(listText, /不会调用模型/)
  record('META-01', 'Plugins list renders the installed zh locale title and truthful description', true, {
    title: 'GitBrain 摘录', description: descriptionLine,
  })
  await listRow.scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  await listRow.click()
  await page.getByText('GitBrain 摘录', { exact: true }).first().waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(900)
  const bodyText = (await page.locator('body').innerText()).replace(/\u00a0/g, ' ')
  assert.match(bodyText, /GitBrain 摘录/)
  assert.match(bodyText, /v0\.1\.0/)
  assert.match(bodyText, /dsh-gitbrain-capture/)
  assert.match(bodyText, /在 DSH 聊天中选中文字并点“摘到 GitBrain”/)
  assert.match(bodyText, /不会调用模型/)
  assert.match(bodyText, /包含的组件/)
  assert.match(bodyText, /运行中/)
  const images = await page.locator('img').evaluateAll(elements => elements.map(image => ({
    alt: image.alt,
    naturalWidth: image.naturalWidth,
    naturalHeight: image.naturalHeight,
    complete: image.complete,
    source: image.getAttribute('src')?.startsWith('data:image/svg+xml') ? 'inline-svg' : 'host-resource',
  })))
  assert.equal(images.some(image => image.alt === 'DSH 对话上方打开的 GitBrain 摘录校样卡' && image.naturalWidth === 640 && image.naturalHeight === 300 && image.complete), true)
  assert.equal(images.some(image => image.source === 'inline-svg' && image.naturalWidth === 36 && image.naturalHeight === 36 && image.complete), true)
  assert.equal(images.filter(image => image.source === 'inline-svg' && image.naturalWidth === 36 && image.complete).length >= 2, true)
  await page.screenshot({
    path: resolve(outDir, '14-dsh-plugin-details-zh.png'),
    clip: { x: 300, y: 0, width: 1020, height: 880 },
  })
  record('META-02', 'zh plugin detail page renders icon, description and the packaged SVG feature image', true, {
    versionVisible: true, packageNameVisible: true, componentRunning: true, images,
    screenshotClip: { x: 300, y: 0, width: 1020, height: 880 },
    note: 'Rendered in the real Plugin Manager using the installed tgz. English locale is covered by bundle validation; the UI language was not switched in this run.',
  })
  record('META-03', 'plugin metadata view has no page or console errors', pageErrors.length === 0 && consoleErrors.length === 0, { pageErrors, consoleErrors })
  const summary = { total: cases.length, passed: cases.filter(item => item.pass).length, failed: cases.filter(item => !item.pass).length }
  writeFileSync(resolve(outDir, 'metadata-results.json'), JSON.stringify({
    schemaVersion: 1,
    suite: 'GitBrain formal DSH bundle — real Plugin Manager metadata display',
    startedAt, finishedAt: new Date().toISOString(),
    runtime: { node: process.version, browser: browser.version() },
    summary, cases, pageErrors, consoleErrors,
  }, null, 2) + '\n')
  console.log('SUMMARY=' + JSON.stringify(summary))
  if (summary.failed || pageErrors.length || consoleErrors.length) process.exitCode = 1
} catch (error) {
  record('FLOW-ERROR', 'metadata verification aborted', false, { message: sanitize(error?.message || error) })
  writeFileSync(resolve(outDir, 'metadata-results.json'), JSON.stringify({ startedAt, cases, pageErrors, consoleErrors }, null, 2) + '\n')
  console.error('VERIFY_FAILED ' + sanitize(error?.message || error))
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
}
