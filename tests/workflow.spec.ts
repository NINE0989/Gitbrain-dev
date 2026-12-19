import { test, expect } from '@playwright/test'

test('select a phrase and preserve the rest of the paragraph', async ({ page }) => {
  await page.goto('/')
  const paragraph = page.getByLabel('修改第2段')
  const bounds = await paragraph.evaluate(el => {
    const range = document.createRange()
    range.setStart(el.firstChild!, 0)
    range.setEnd(el.firstChild!, 3)
    return range.getBoundingClientRect().toJSON()
  })
  const y = bounds.y + bounds.height / 2
  await page.mouse.move(bounds.x + 1, y)
  await page.mouse.down()
  await page.mouse.move(bounds.right - 1, y, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByLabel('替换为')).toHaveValue('第一版')
  await page.getByLabel('替换为').fill('原型')
  await page.getByText('确认写入').click()
  await expect(paragraph).toContainText('原型将以独立 Web 应用上线')
})

test('review, commit, reload, export and reject an outdated proposal', async ({ page, context }) => {
  await page.goto('/')
  const other = await context.newPage()
  await other.goto('/')
  await other.getByLabel('替换为').fill('过期的想法')
  await page.getByText('插件接入', { exact: true }).click()
  await page.getByText('用选材填入 ↓').click()
  await expect(page.locator('article')).not.toContainText('Obsidian')
  await page.getByText('确认写入').click()
  await expect(page.locator('article')).toContainText('Obsidian')
  await expect(page.locator('aside')).toContainText('插件接入 ·')
  await other.getByText('确认写入').click()
  await expect(other.getByRole('alert')).toContainText('原稿已变化')
  await expect(other.getByLabel('替换为')).toHaveValue('过期的想法')
  await page.reload()
  await expect(page.locator('article')).toContainText('Obsidian')
  const download = page.waitForEvent('download')
  await page.getByText('导出 Markdown ↓').click()
  const stream = await (await download).createReadStream()
  let text = ''
  stream.setEncoding('utf8')
  for await (const chunk of stream) text += chunk
  expect(text).toContain('Obsidian')
  expect(text).not.toMatch(/插件接入 ·|过期的想法|第一版将以/)
})

test('discard leaves the current version unchanged on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByLabel('替换为').fill('不采用')
  await page.getByText('放弃').click()
  await expect(page.locator('article')).not.toContainText('不采用')
  await page.getByLabel('修改第1段').click()
  await expect(page.getByLabel('替换为')).toHaveValue(/^整理一份/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
