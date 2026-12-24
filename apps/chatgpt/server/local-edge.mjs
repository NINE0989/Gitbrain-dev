import { chromium } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { preview } from './local-view.mjs'
import { createStore } from './workspace.mjs'

const dir = mkdtempSync(join(tmpdir(),'gitbrain-preview-'))
const file = join(dir,'test.sqlite')
const store = createStore(file,'local','test')
const initial = store.run('open_workspace',{title:'测试',question:'x > 0',answer:'1'})
const server = preview(file,'test',initial.title)
await once(server,'listening')
const url = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({channel:'msedge'})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const denied = await page.request.post(url+'/document',{data:{name:'get_workspace'},headers:{Origin:'https://example.org'}})
  assert.equal(denied.status(),403)
  await page.goto(url)
  await page.getByText('已同步',{exact:true}).waitFor()
  await page.fill('#answer','x = 1')
  await page.click('#save')
  await page.getByText('v1',{exact:true}).waitFor()
  await page.reload()
  await page.getByText('已同步',{exact:true}).waitFor()
  assert.equal(await page.inputValue('#answer'),'x = 1')
  await page.locator('#question').press('Control+a')
  await page.locator('#quote').getByText('x > 0',{exact:true}).waitFor()
  await page.fill('#prompt','改成非负呢')
  await page.click('#ask')
  await page.locator('#draft').waitFor()
  const draft = await page.inputValue('#draft')
  assert.ok(!draft.includes(initial.key))
  store.run('stage_proposal',{...JSON.parse(draft.split('\n').at(-1)),reply:'0 或 1',replacement:'x ≥ 0'})
  await page.click('#accept')
  await page.getByText('v2',{exact:true}).waitFor()
  assert.equal(store.run('get_workspace',initial).question,'x ≥ 0')
  await page.click('#solve')
  await page.locator('#draft').waitFor()
  const context = JSON.parse((await page.inputValue('#draft')).split('\n').at(-1))
  assert.equal(context.question,'x ≥ 0')
  assert.equal(context.node,'answer')
  assert.equal(context.quote,'x = 1')
  store.run('stage_proposal',{...context,reply:'包含零',replacement:'x = 0 或 x = 1'})
  await page.getByRole('button',{name:'采用新解答'}).click()
  await page.getByText('v3',{exact:true}).waitFor()
  assert.equal(store.run('get_workspace',initial).answer,'x = 0 或 x = 1')
  console.log('PASS local preview')
} finally {
  await browser.close()
  server.close()
  await once(server,'close')
  store.close()
  rmSync(dir,{recursive:true,maxRetries:3})
}
