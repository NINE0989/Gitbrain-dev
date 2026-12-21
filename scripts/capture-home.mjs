// Reproducible homepage evidence capture.
//
//   1. npm run build -w @gitbrain/web
//   2. node scripts/capture-home.mjs
//
// Starts its own `vite preview` on 127.0.0.1:4193 (override with
// GITBRAIN_HOME_CAPTURE_PORT) so it never touches the shared 4189 preview.
// Screenshots, computed-style measurements and handoff timings are written to
// .work/member02/home-visual/ (git-ignored). It uses the installed Edge via
// Playwright; nothing here is a substitute for a real user / real IME / phone.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { access, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const outDir = path.join(root, '.work', 'member02', 'home-visual')
const port = Number(process.env.GITBRAIN_HOME_CAPTURE_PORT || 4193)
const base = `http://127.0.0.1:${port}/`
const browserName = process.env.GITBRAIN_BROWSER || 'msedge'
await mkdir(outDir, { recursive: true })
await access(path.join(root, 'apps/web/dist/index.html')).catch(() => {
  console.error('apps/web/dist is missing. Run `npm run build -w @gitbrain/web` first.')
  process.exit(1)
})

const server = spawn(process.execPath, [
  path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1',
  '--port', String(port), '--strictPort', '--bypass-lock'
], { cwd: path.join(root, 'apps/web'), stdio: 'ignore' })

async function waitForServer() {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(base)
      if (response.ok) return
    } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error('preview server did not start at ' + base)
}

const screenshotPath = name => path.join(outDir, name + '.png')
const rgb = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number)
const luminance = ([r, g, b]) => {
  const channel = value => {
    const s = value / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}
const contrast = (a, b) => {
  const la = luminance(rgb(a)), lb = luminance(rgb(b))
  return Number(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(2))
}

const metrics = {}
const timing = {}
let browser
try {
  await waitForServer()
  browser = await chromium.launch({ channel: browserName, headless: true })

  async function open(viewport, { storage, reduced = false, touch = false, beforeGoto } = {}) {
    const context = await browser.newContext({
      viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch
    })
    if (storage) await context.addInitScript(value => localStorage.setItem('gitbrain:display:1', JSON.stringify(value)), storage)
    if (beforeGoto) await beforeGoto(context)
    const page = await context.newPage()
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
    return { context, page }
  }
  async function visit(page) {
    await page.goto(base, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
  }
  async function shot(page, name) {
    await page.screenshot({ path: screenshotPath(name), animations: 'disabled' })
  }
  async function measure(page) {
    return page.evaluate(() => {
      const box = selector => {
        const el = document.querySelector(selector)
        if (!el) return null
        const rect = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        return {
          x: +rect.x.toFixed(1), y: +rect.y.toFixed(1), w: +rect.width.toFixed(1), h: +rect.height.toFixed(1),
          font: style.fontSize, lineHeight: style.lineHeight, color: style.color,
          background: style.backgroundColor, align: style.textAlign, overflow: style.textOverflow
        }
      }
      const selectors = ['.brand', '.brand span', '.recent > button', '.settings-button', '.home header', '.home main',
        '.wave', '.prompt-entry', '.prompt-entry > textarea', '.prompt-hint', '.gb-promise', '.gb-controls',
        '.gb-keyhint', '.gb-touch-hint', '.gb-notice', '.gb-button-primary', '.gb-button-secondary', '.gb-footer',
        '.gb-dsh-note', '.gb-example-link', '.gb-topics', '.gb-topics-label', '.gb-handoff', '.gb-handoff-title',
        '.gb-handoff-status']
      return {
        viewport: [innerWidth, innerHeight],
        scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        active: document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim().slice(0, 24) || document.activeElement?.tagName,
        boxes: Object.fromEntries(selectors.map(selector => [selector, box(selector)])),
        paper: document.querySelector('.gb-home, .gb-handoff')
          ? getComputedStyle(document.querySelector('.gb-home, .gb-handoff')).getPropertyValue('--gb-paper').trim() : null,
        homeBackground: document.querySelector('.gb-home') ? getComputedStyle(document.querySelector('.gb-home')).backgroundColor : null,
        handoffBackground: document.querySelector('.gb-handoff') ? getComputedStyle(document.querySelector('.gb-handoff')).backgroundColor : null,
        homeText: document.querySelector('.home main')?.innerText ?? null,
        notice: document.querySelector('.gb-notice')?.textContent ?? null
      }
    })
  }
  async function record(name, page) {
    metrics[name] = await measure(page)
  }

  // Empty and typed states across the requested viewports.
  const viewports = {
    '1440x900': { width: 1440, height: 900 }, '1280x800': { width: 1280, height: 800 },
    '1024x768': { width: 1024, height: 768 }, '390x844': { width: 390, height: 844 },
    '360x720': { width: 360, height: 720 }, '320x640': { width: 320, height: 640 }
  }
  for (const [label, viewport] of Object.entries(viewports)) {
    {
      const { context, page } = await open(viewport)
      await visit(page)
      await shot(page, `empty-${label}`)
      await record(`empty-${label}`, page)
      await context.close()
    }
    {
      const { context, page } = await open(viewport)
      await visit(page)
      await page.getByLabel('开启话题').fill('先做 Web 原型')
      await shot(page, `typing-${label}`)
      await record(`typing-${label}`, page)
      await context.close()
    }
  }

  // Multiline: the wave/header stay put; a long block scrolls inside the field.
  for (const [label, viewport] of [['1440x900', { width: 1440, height: 900 }], ['390x844', { width: 390, height: 844 }], ['320x640', { width: 320, height: 640 }]]) {
    const { context, page } = await open(viewport)
    await visit(page)
    await page.getByLabel('开启话题').fill('第一行：先做 Web 原型\n第二行：保留插件验证接口，再决定接下来写什么\n第三行：验收时看可编辑初稿、空白拦截与交接状态')
    await shot(page, `multiline-${label}`)
    await record(`multiline-${label}`, page)
    await context.close()
  }
  {
    const { context, page } = await open({ width: 320, height: 640 })
    await visit(page)
    await page.getByLabel('开启话题').fill(Array.from({ length: 12 }, (_, i) => `第 ${i + 1} 行：沿着这句话继续写下去。`).join('\n'))
    await shot(page, 'long-scroll-320x640')
    await record('long-scroll-320x640', page)
    await context.close()
  }

  // Whitespace + Enter: the refusal line, no actions, native caret restored.
  {
    const { context, page } = await open({ width: 1440, height: 900 })
    await visit(page)
    const field = page.getByLabel('开启话题')
    await field.fill('   ')
    await field.press('Enter')
    await shot(page, 'whitespace-refusal-1440x900')
    await record('whitespace-refusal-1440x900', page)
    await context.close()
  }

  // UI size 20 via the app's own stored display setting.
  for (const [label, viewport] of [['1440x900', { width: 1440, height: 900 }], ['390x844', { width: 390, height: 844 }], ['320x640', { width: 320, height: 640 }]]) {
    const { context, page } = await open(viewport, { storage: { reading: 20, ui: 20 } })
    await visit(page)
    await shot(page, `ui20-empty-${label}`)
    await record(`ui20-empty-${label}`, page)
    await page.getByLabel('开启话题').fill('先做 Web 原型，再验证这句话')
    await shot(page, `ui20-typing-${label}`)
    await record(`ui20-typing-${label}`, page)
    await context.close()
  }

  // Recent topics: empty home plus a real topic created through the UI.
  {
    const { context, page } = await open({ width: 1440, height: 900 })
    await visit(page)
    await page.getByRole('button', { name: '最近话题' }).click()
    await shot(page, 'recent-empty-1440x900')
    await record('recent-empty-1440x900', page)
    await context.close()
  }
  {
    const { context, page } = await open({ width: 390, height: 844 })
    await visit(page)
    await page.getByRole('button', { name: '最近话题' }).click()
    await shot(page, 'recent-empty-390x844')
    await record('recent-empty-390x844', page)
    await context.close()
  }
  {
    const { context, page } = await open({ width: 1440, height: 900 })
    await page.route('**/api/assist', route => route.fulfill({ contentType: 'application/x-ndjson', body: '{"delta":"初稿"}\n{"done":true}\n' }))
    await visit(page)
    await page.getByLabel('开启话题').fill('为团队写一份清晰的首页说明')
    await page.getByLabel('开启话题').press('Enter')
    await page.locator('.paper.root input.title').waitFor()
    await page.waitForTimeout(500)
    await page.screenshot({ path: screenshotPath('board-after-submit-1440x900') })
    await record('board-after-submit-1440x900', page)
    await page.getByTitle('返回首页').click()
    await page.getByText('保留草稿离开').click()
    await page.getByLabel('开启话题').waitFor()
    await page.getByRole('button', { name: '最近话题' }).click()
    await shot(page, 'recent-real-1440x900')
    await record('recent-real-1440x900', page)
    await context.close()
  }

  // Handoff holding: rAF is frozen on purpose so the opaque sheet stays up for a
  // statically readable screenshot; timing is measured separately below on the
  // unmodified build. This is only a visual-inspection shim.
  for (const [label, viewport] of [['1440x900', { width: 1440, height: 900 }], ['390x844', { width: 390, height: 844 }], ['320x640', { width: 320, height: 640 }]]) {
    const { context, page } = await open(viewport, {
      beforeGoto: context => context.addInitScript(() => { window.requestAnimationFrame = () => 1 })
    })
    await page.route('**/api/assist', () => {})
    await visit(page)
    await page.getByLabel('开启话题').fill('先做 Web 原型')
    await page.getByLabel('开启话题').press('Enter')
    await page.locator('.gb-handoff').waitFor()
    await page.waitForTimeout(150)
    await shot(page, `handoff-holding-${label}`)
    await record(`handoff-holding-${label}`, page)
    await page.waitForTimeout(1500)
    await shot(page, `handoff-holding-slow-${label}`)
    await record(`handoff-holding-slow-${label}`, page)
    await context.close()
  }

  // A real mid-fade frame captured as soon as the sheet enters revealing.
  {
    const { context, page } = await open({ width: 1440, height: 900 })
    await page.route('**/api/assist', () => {})
    await visit(page)
    await page.getByLabel('开启话题').fill('先做 Web 原型')
    await page.getByLabel('开启话题').press('Enter')
    try {
      await page.waitForFunction(() => document.querySelector('.gb-handoff')?.getAttribute('data-phase') === 'revealing', null, { timeout: 3000 })
      await page.screenshot({ path: screenshotPath('handoff-revealing-1440x900') })
      metrics['handoff-revealing-1440x900'] = { note: 'screenshot request started while data-phase=revealing; DOM may already be removed when measured', measured: await measure(page) }
    } catch (error) {
      metrics['handoff-revealing-1440x900'] = { error: String(error) }
    }
    await context.close()
  }

  // Coarse pointer context (touch): touch legend, no physical Shift needed.
  {
    const { context, page } = await open({ width: 390, height: 844 }, { touch: true })
    await visit(page)
    await page.getByLabel('开启话题').fill('用触屏写两行')
    await shot(page, 'touch-390-empty-typing')
    await page.getByRole('button', { name: '换行', exact: true }).tap()
    await page.waitForTimeout(120)
    await shot(page, 'touch-390-after-newline')
    await record('touch-390-after-newline', page)
    await context.close()
  }

  // Reduced motion: the wave is still, the handoff is visible, then removed.
  {
    const { context, page } = await open({ width: 1440, height: 900 }, { reduced: true })
    await page.route('**/api/assist', () => {})
    await visit(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByLabel('开启话题').fill('安静地交接')
    await page.getByLabel('开启话题').press('Enter')
    await shot(page, 'reduced-after-submit-1440x900')
    await record('reduced-after-submit-1440x900', page)
    await page.waitForTimeout(500)
    await shot(page, 'reduced-board-1440x900')
    await record('reduced-board-1440x900', page)
    await context.close()
  }

  // Handoff timing on the untouched build, through a blocked /api/assist so the
  // Board stays in its waiting state. Probe = keydown capture + MutationObserver + rAF.
  for (const [label, viewport] of [['1440x900', { width: 1440, height: 900 }], ['390x844', { width: 390, height: 844 }]]) {
    const { context, page } = await open(viewport)
    await page.addInitScript(() => {
      const w = window
      w.__submitAt = 0
      w.__samples = []
      w.__uuids = 0
      const original = crypto.randomUUID.bind(crypto)
      crypto.randomUUID = () => { w.__uuids++; return original() }
      const snapshot = kind => {
        const handoff = document.querySelector('.gb-handoff')
        const label = document.querySelector('.progress-label')
        const title = document.querySelector('.paper.root input.title')
        w.__samples.push({
          kind, at: performance.now(), handoff: !!handoff, phase: handoff?.dataset.phase ?? null,
          home: !!document.querySelector('.home.gb-home'), board: !!document.querySelector('.board'),
          progress: !!label, label: label?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
          title: title?.value ?? '', handoffTitle: document.querySelector('.gb-handoff-title')?.textContent ?? ''
        })
      }
      w.__snapshot = snapshot
      window.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !w.__submitAt) { w.__submitAt = performance.now(); snapshot('keydown') }
      }, true)
      const start = () => {
        snapshot('start')
        new MutationObserver(() => snapshot('mutation')).observe(document.body, {
          subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'data-phase']
        })
        let frames = 0
        const tick = () => { snapshot('raf'); if (++frames < 2400) requestAnimationFrame(tick) }
        requestAnimationFrame(tick)
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
      else start()
    })
    await page.route('**/api/assist', () => {})
    await visit(page)
    await page.getByLabel('开启话题').fill('先做 Web 原型')
    await page.getByLabel('开启话题').press('Enter')
    await page.locator('.progress-label').waitFor()
    await page.locator('.gb-handoff').waitFor({ state: 'detached' })
    await page.waitForTimeout(120)
    const probe = await page.evaluate(() => ({ submitAt: window.__submitAt, samples: window.__samples, uuids: window.__uuids }))
    const after = probe.samples.filter(sample => sample.at >= probe.submitAt)
    const first = after.find(sample => sample.handoff)
    const boardFirst = after.find(sample => sample.board)
    const reveal = after.find(sample => sample.phase === 'revealing')
    const gone = reveal && after.find(sample => sample.at > reveal.at && !sample.handoff && sample.board)
    const paintedUnder = after.filter(sample => sample.kind === 'raf' && sample.board && sample.progress && sample.phase === 'holding')
    timing[label] = {
      note: 'single lab run, ms relative to the Enter keydown; Edge + blocked /api/assist; not a real-network performance claim',
      submitAt: probe.submitAt,
      handoffFirst: first && +(first.at - probe.submitAt).toFixed(2),
      handoffFirstKind: first?.kind,
      boardDomFirst: boardFirst && +(boardFirst.at - probe.submitAt).toFixed(2),
      revealStart: reveal && +(reveal.at - probe.submitAt).toFixed(2),
      handoffGone: gone && +(gone.at - probe.submitAt).toFixed(2),
      fadeMs: gone && reveal ? +(gone.at - reveal.at).toFixed(2) : null,
      boardPaintedWhileHoldingFrames: paintedUnder.length,
      boardPaintedLabel: paintedUnder.find(sample => sample.label.includes('等待'))?.label ?? '',
      blankRafFrames: after.filter(sample => sample.kind === 'raf' && first && sample.at >= first.at && reveal && sample.at <= reveal.at && !sample.handoff && !sample.home && !sample.board).length,
      handoffTitle: first?.handoffTitle ?? null,
      boardTitle: after.find(sample => sample.title)?.title ?? null,
      uuids: probe.uuids,
      samples: probe.samples.length
    }
    await context.close()
  }

  // Contrast of the colours as actually computed from the final DOM.
  {
    const { context, page } = await open({ width: 1440, height: 900 })
    await visit(page)
    const colours = await page.evaluate(() => {
      const css = selector => getComputedStyle(document.querySelector(selector))
      return {
        paper: css('.gb-home').backgroundColor,
        textarea: css('.prompt-entry > textarea').color,
        hint: css('.prompt-hint').color,
        promise: css('.gb-promise').color,
        help: css('.gb-keyhint').color,
        footer: css('.gb-footer').color,
        brandMark: css('.brand span').backgroundColor,
        brandMarkInk: css('.brand span').color
      }
    })
    await page.getByLabel('开启话题').fill('对比度')
    const button = await page.evaluate(() => {
      const primary = getComputedStyle(document.querySelector('.gb-button-primary'))
      const secondary = getComputedStyle(document.querySelector('.gb-button-secondary'))
      return { primaryBg: primary.backgroundColor, primaryInk: primary.color, secondaryBorder: secondary.borderTopColor, secondaryInk: secondary.color, secondaryBg: secondary.backgroundColor }
    })
    metrics.contrast = {
      measured: { ...colours, ...button },
      ratios: {
        'ink on paper': contrast(colours.textarea, colours.paper),
        'soft hint/promise on paper': contrast(colours.promise, colours.paper),
        'help/footer on paper': contrast(colours.footer, colours.paper),
        'primary label on primary fill': contrast(button.primaryInk, button.primaryBg),
        'secondary border on paper': contrast(button.secondaryBorder, colours.paper),
        'secondary label on paper': contrast(button.secondaryInk, colours.paper),
        'brand mark on its dark tile': contrast(colours.brandMarkInk, colours.brandMark)
      },
      note: 'sRGB contrast computed from computed colours; handoff uses the same tokens. Not a full WCAG audit.'
    }
    await context.close()
  }
} finally {
  if (browser) await browser.close()
  server.kill()
}

await writeFile(path.join(outDir, 'home-metrics.json'), JSON.stringify(metrics, null, 2) + '\n')
await writeFile(path.join(outDir, 'handoff-timing.json'), JSON.stringify(timing, null, 2) + '\n')
console.log('captured', Object.keys(metrics).length, 'home states; handoff timing:', JSON.stringify(timing, null, 2))
