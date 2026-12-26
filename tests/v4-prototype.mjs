import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, expect } from '@playwright/test'

const base = process.env.GITBRAIN_V4_URL || 'http://127.0.0.1:4188/'
let browser

before(async () => {
  browser = await chromium.launch({ channel: process.env.GITBRAIN_BROWSER || 'chrome' })
  console.log('Chromium version', browser.version())
})

after(async () => {
  await browser?.close()
})

for (const entry of ['GitBrain-V4.html', 'gitbrain-v4/index.html']) {
  test(`${entry} opens the sample workspace`, async () => {
    const page = await browser.newPage({ viewport: { width: 1320, height: 840 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await page.goto(new URL(entry, base).href)
      await expect(page.getByRole('textbox', { name: '在这里输入你的想法' })).toBeVisible()
      await page.getByRole('button', { name: '我的工作区' }).click()
      await expect(page.getByRole('link', { name: /GitBrain 产品方案/ })).toBeVisible()
      assert.deepEqual(errors, [])
    } finally {
      await page.close()
    }
  })
}

async function openSample(page) {
  await page.goto(new URL('gitbrain-v4/index.html', base).href)
  await page.getByRole('button', { name: '我的工作区' }).click()
  await page.getByRole('link', { name: /GitBrain 产品方案/ }).click()
  await expect(page.locator('#lines .edge')).toHaveCount(2)
}

test('section collapse moves the connection and reopening restores its original anchor', async () => {
  const page = await browser.newPage({ viewport: { width: 1320, height: 840 }, reducedMotion: 'reduce' })
  try {
    await openSample(page)
    const section = page.locator('.paper.parent [data-part="0"]')
    const toggle = section.getByRole('button', { name: '折叠或展开章节' })
    const anchor = page.locator('#lines .dot').first()
    const initial = await anchor.getAttribute('cy')
    assert.ok(Number.isFinite(Number(initial)) && initial !== null)

    const cards = await page.locator('.paper.child').evaluateAll(nodes =>
      nodes.map(node => {
        const { top, bottom } = node.getBoundingClientRect()
        return { top, bottom }
      }),
    )
    assert.ok(cards[0].bottom < cards[1].top)

    await toggle.click()
    await expect(section).toHaveClass(/\boff\b/)
    await expect(anchor).not.toHaveAttribute('cy', initial)
    await toggle.click()
    await expect(section).not.toHaveClass(/\boff\b/)
    await expect.poll(async () => Math.abs(Number(await anchor.getAttribute('cy')) - Number(initial))).toBeLessThan(2)
  } finally {
    await page.close()
  }
})

test('compare two branches and confirm the proposed text before it persists and exports', async () => {
  const page = await browser.newPage({ viewport: { width: 1320, height: 840 }, acceptDownloads: true })
  const marker = '先验证 Web 画布，再评估插件接口。'
  try {
    await openSample(page)
    await page.locator('.paper.child [data-a^="pick:"]').first().click()
    await page.locator('.paper.child [data-a^="pick:"]').nth(1).click()
    await page.getByRole('button', { name: '比较', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.locator('.compare h4')).toHaveCount(2)
    await dialog.locator('#judgment').fill(marker)
    await dialog.getByRole('button', { name: '写入文稿' }).click()
    await dialog.getByRole('button', { name: /整理为初稿/ }).click()
    await expect(dialog.locator('#preview')).toContainText(marker)
    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await page.locator('[data-a="view:write"]').click()
    await expect(page.locator('.manuscript')).not.toContainText(marker)
    await page.locator('[data-a="view:explore"]').click()

    await page.locator('.paper.child [data-a^="toWrite:"]').first().click()
    await dialog.getByRole('button', { name: /整理为初稿/ }).click()
    await dialog.locator('#proposal').fill(marker)
    await dialog.getByRole('button', { name: '确认写入' }).click()
    const manuscript = page.locator('.manuscript')
    await expect(manuscript).toContainText(marker)
    await page.reload()
    await expect(manuscript).toContainText(marker)

    await page.locator('[data-a="export"]').click()
    const pendingDownload = page.waitForEvent('download')
    await dialog.getByRole('button', { name: /仅导出文稿/ }).click()
    const download = await pendingDownload
    const stream = await download.createReadStream()
    const chunks = []
    for await (const chunk of stream) chunks.push(chunk)
    const markdown = Buffer.concat(chunks).toString('utf8')
    assert.ok(markdown.includes(marker))
    assert.ok(!markdown.includes('## 来源与探索'))
  } finally {
    await page.close()
  }
})
