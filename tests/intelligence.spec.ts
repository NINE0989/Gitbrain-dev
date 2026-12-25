import {test, expect} from '@playwright/test'
import {existsSync} from 'node:fs'

test('local worker indexes the current draft and typing never calls a remote model',async({page})=>{
  let sent=0
  await page.route('**/api/assist',route=>{sent++;return route.abort()})
  await page.goto('/#demo')
  await page.getByLabel('继续话题').fill('试用到期')
  await page.getByRole('button',{name:'打开侧边栏'}).click()
  await page.getByTitle('设置').click()
  await page.getByText('智能辅助').click()
  const installed=existsSync('apps/web/public/models/bge-zh-75c43b0/model_int8.onnx')
  await expect(page.getByRole('dialog')).toContainText(installed?'BGE 中文模型已就绪':'本地模型不可用',{timeout:15000})
  await page.screenshot({path:test.info().outputPath('intelligence.png'),animations:'disabled'})
  await page.getByLabel('本地语义检索').uncheck()
  await page.getByLabel('允许按需联网').uncheck()
  await expect(page.getByRole('dialog')).toContainText('仅使用关键词')
  expect(sent).toBe(0)
})

test('find uses the local semantic index and excludes removed content',async({page})=>{
  test.skip(!existsSync('apps/web/public/models/bge-zh-75c43b0/model_int8.onnx'),'optional weights')
  const calls:string[]=[]
  await page.route('**/api/assist',route=>{calls.push(route.request().url());return route.abort()})
  await page.goto('/#demo')
  await page.getByLabel('Markdown 源码').click()
  await page.getByLabel('Markdown 正文').fill('发展公共交通可以缓解堵车问题。\n\n苹果可以用来制作果酱。')
  await page.getByLabel('Markdown 源码').click()
  await page.getByLabel('查找画布').click()
  await page.getByLabel('查找关键词或概念').fill('如何减轻路面拥堵？')
  const match=page.locator('.local-find button').first()
  await expect(match).toContainText('发展公共交通',{timeout:15000})
  await match.click()
  await page.getByLabel('Markdown 源码').click()
  await page.getByLabel('Markdown 正文').fill('苹果可以用来制作果酱。')
  await page.getByLabel('Markdown 源码').click()
  await page.keyboard.press('Control+Shift+f')
  await page.getByLabel('查找关键词或概念').fill('公交')
  await expect(page.locator('.local-find [role=status]')).not.toContainText('正在')
  await expect(page.locator('.local-find')).not.toContainText('发展公共交通')
  expect(calls).toHaveLength(0)
})
