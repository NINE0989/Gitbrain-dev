import {expect,test,type Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {unzipSync} from 'fflate'

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const picture={name:'对照.png',mimeType:'image/png',buffer:png}

async function download(page:Page,action:string) {
  const event=page.waitForEvent('download')
  await page.getByLabel(action,{exact:true}).click()
  const file=await event
  return readFile(await file.path())
}

test('spaced model tables render, remain editable and export with math and code intact',async({page})=>{
  const table='|能力|dsh|应用内|\n\n|---|:---:|---:|\n\n|**画布**|支持|$x_1$|\n\n|编辑器|可用|可用|'
  const delta=table+'\n\n~~~md\n'+table+'\n~~~'
  await page.route('**/api/assist',route=>route.fulfill({body:JSON.stringify({delta})+'\n{"done":true}\n'}))
  await page.goto('/')
  const field=page.getByLabel('开启话题')
  await field.fill('比较')
  await field.press('Enter')
  const body=page.getByLabel('文稿正文')
  await expect(body.locator('table')).toHaveCount(1)
  await expect(body.locator('th')).toHaveCount(3)
  await expect(body.locator('td')).toHaveCount(6)
  await expect(body.locator('td strong')).toHaveText('画布')
  await expect(body.locator('td .katex')).toHaveCount(1)
  await expect(body.locator('pre')).toContainText('|---|')
  await body.locator('td').last().click()
  await page.keyboard.press('End')
  await page.keyboard.insertText('已验证')
  const md=(await download(page,'导出 Markdown')).toString()
  expect(md).toContain('已验证')
  expect(md).toContain('$x_1$')
  await page.getByLabel('Markdown 源码').click()
  await page.getByLabel('Markdown 正文').fill(md)
  await page.getByLabel('Markdown 源码').click()
  await expect(body.locator('td')).toHaveCount(6)
  await expect(body.locator('td').last()).toContainText('已验证')
})

test('images survive drafts, versions and Markdown round trips; exports include actual bytes',async({page})=>{
  await page.goto('/#demo')
  const body=page.getByLabel('文稿正文')
  await body.click()
  await page.keyboard.press('Control+End')
  await page.getByLabel('选择正文图片').setInputFiles(picture)
  const img=body.locator('img[alt="对照"]')
  await expect(img).toHaveJSProperty('naturalWidth',1)
  await page.reload()
  await expect(img).toHaveJSProperty('naturalWidth',1)
  await page.getByLabel('Markdown 源码').click()
  const md=page.getByLabel('Markdown 正文')
  await expect(md).toHaveValue(/!\[对照\]\(assets\//)
  await md.fill((await md.inputValue())+'\n\n新段落')
  await page.getByLabel('Markdown 源码').click()
  await expect(img).toHaveJSProperty('naturalWidth',1)
  await page.getByRole('button',{name:'保存',exact:true}).click()
  await expect(page.getByLabel('版本历史')).toContainText('v2')
  await page.reload()
  await expect(img).toHaveJSProperty('naturalWidth',1)
  const output=(await download(page,'导出 Markdown')).toString()
  expect(output).toContain('![对照](data:image/png;base64,'+png.toString('base64')+')')
  const zip=unzipSync(await download(page,'打包文稿和图片'))
  const src=Object.keys(zip).find(name=>name.startsWith('assets/'))!
  expect(Buffer.from(zip[src]!)).toEqual(png)
  expect(Buffer.from(zip['GitBrain 产品方案.md']!).toString()).toContain('![对照]('+src+')')
  await page.getByLabel('Markdown 源码').click()
  await md.fill(output)
  await page.getByLabel('Markdown 源码').click()
  await expect(img).toHaveJSProperty('naturalWidth',1)
})
