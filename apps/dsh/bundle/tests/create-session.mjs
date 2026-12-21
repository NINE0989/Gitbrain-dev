// Create one synthetic DSH session through the real Web UI and the official
// mock LLM server. Requires DSH_WEB_LOG pointing at a running isolated profile.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const logPath = process.env.DSH_WEB_LOG
if (!logPath) throw new Error('DSH_WEB_LOG is required')
const log = readFileSync(logPath, 'utf8').replaceAll('\0', '')
const match = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)
if (!match) throw new Error('No local authenticated DSH URL found in DSH_WEB_LOG')
const url = match[0]
const prompt = process.env.DSH_PROMPT || '请用三段文字说明沸点与气压的关系。'
const expected = process.env.GITBRAIN_MOCK_MODE === 'overlong'
  ? '超长校样：'
  : '水在标准大气压下的沸点是 100 摄氏度。'
const longTail = '长文校样：'
const overlongTail = '超长校样：'
const mode = process.env.GITBRAIN_MOCK_MODE === 'overlong' ? overlongTail : longTail
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 924 }, colorScheme: 'dark' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message.slice(0, 300)))
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2200)
  const proceed = page.getByRole('button', { name: '继续', exact: true })
  const composer = page.locator('[data-composer-input]').first()
  await composer.waitFor({ state: 'visible', timeout: 20_000 })
  for (let attempt = 0; attempt < 16; attempt++) {
    if (await proceed.isVisible().catch(() => false)) {
      await proceed.click().catch(() => {})
      await page.waitForTimeout(600)
      continue
    }
    if (await composer.getAttribute('contenteditable').catch(() => null) === 'true') break
    const choose = page.getByRole('button', { name: /选择工作区/ }).first()
    if (await choose.isVisible().catch(() => false)) {
      await choose.click({ timeout: 1200 }).catch(() => {})
    }
    await page.waitForTimeout(450)
  }
  let composerFound = false
  try {
    await composer.waitFor({ state: 'visible', timeout: 20_000 })
    composerFound = true
  } catch {}
  if (process.env.DSH_CREATE_SHOT) {
    await page.screenshot({ path: process.env.DSH_CREATE_SHOT, fullPage: false })
  }
  if (!composerFound) throw new Error('Composer not visible in isolated DSH page')
  await composer.fill(prompt)
  await page.waitForTimeout(300)
  await composer.press('Enter')
  await page.getByText(expected, { exact: false }).first().waitFor({ state: 'visible', timeout: 45_000 })
  await page.getByText(mode, { exact: false }).first().waitFor({ state: 'visible', timeout: 20_000 })
  await page.waitForTimeout(1200)
  const summary = {
    ok: true,
    composerFound,
    answerVisible: await page.getByText(expected, { exact: false }).first().isVisible(),
    longTextVisible: await page.getByText(mode, { exact: false }).first().isVisible(),
    pageTitle: await page.title(),
    pageErrors: errors,
    generatedAt: new Date().toISOString(),
  }
  if (process.env.DSH_CREATE_RESULT) writeFileSync(process.env.DSH_CREATE_RESULT, JSON.stringify(summary, null, 2) + '\n')
  console.log(JSON.stringify(summary))
  if (errors.length) process.exitCode = 1
} catch (error) {
  console.error('CREATE_SESSION_FAILED ' + String(error?.message || error).replace(/token=[^\s&]+/g, 'token=[redacted]'))
  if (process.env.DSH_CREATE_SHOT) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.DSH_CREATE_SHOT }).catch(() => {})
  process.exitCode = 1
} finally {
  await browser.close()
}
