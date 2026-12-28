import {test,expect,type Page} from '@playwright/test'
import {pack} from '@gitbrain/bridge'
import {pageAdapter} from '../apps/browser-extension/adapters/generic.ts'
import {dshCapture} from '../apps/dsh/selection.ts'

async function paste(page:Page,text:string) {
  return page.evaluate(text=>{
    const data=new DataTransfer()
    data.setData('text/plain',text)
    const event=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data})
    document.activeElement!.dispatchEvent(event)
    return event.defaultPrevented
  },text)
}

test('Windows clipboard excerpts are intercepted on home and canvas without changing normal paste',async({page})=>{
  const calls:string[]=[]
  await page.route('**/api/assist',r=>{calls.push(r.request().url());return r.abort()})
  const text='解 x² = x，条件为 x > 0。\r\n答案为 1。'
  const raw=pack({version:1,title:'例题',text,url:'https://example.org/thread'}).replace('\n','\r\n')
  await page.goto('/')
  const input=page.getByLabel('开启话题')
  const dialog=page.getByRole('dialog',{name:'导入摘录'})
  await input.fill('保留原输入')
  expect(await paste(page,'普通文字\r\n第二行')).toBe(false)
  expect(await paste(page,'GitBrain/10\r\n{}')).toBe(false)
  expect(await paste(page,raw)).toBe(true)
  await expect(dialog.locator('blockquote')).toHaveText(text)
  await dialog.getByText('取消',{exact:true}).click()
  await expect(input).toHaveValue('保留原输入')
  await input.focus()
  expect(await paste(page,raw)).toBe(true)
  await dialog.getByText('导入为新话题').click()
  const root=page.locator('.paper.root .prose')
  await expect(root.locator('p')).toHaveText([...text.split('\r\n'),'来源 · example.org'])
  await expect(root.locator('a')).toHaveAttribute('href','https://example.org/thread')
  await page.getByLabel('继续话题').focus()
  expect(await paste(page,raw)).toBe(true)
  await dialog.getByText('导入为节点').click()
  await expect(page.locator('.paper.child .prose')).toContainText('答案为 1。')
  expect(calls).toHaveLength(0)
})

test('capture previews a literal excerpt on home and canvas, without provider calls',async({page})=>{
  const calls:string[]=[]
  await page.route('**/api/assist',r=>{calls.push(r.request().url());return r.abort()})
  const value=await pageAdapter(async()=>({version:1,title:'例题',text:'**常数** <img src=x> $x$',
    url:'https://example.org/thread?q=private#y'})).capture()
  const raw=pack(value!)
  await page.goto('/')
  await page.getByLabel('开启话题').focus()
  await paste(page,raw)
  await expect(page.getByRole('dialog')).not.toContainText('private')
  await page.getByText('取消',{exact:true}).click()
  await expect(page.getByLabel('开启话题')).toHaveValue('')
  await paste(page,raw)
  await page.getByText('导入为新话题').click()
  await expect(page.locator('.paper.root .prose')).toContainText('**常数** <img src=x>')
  await expect(page.locator('.paper.root .prose img')).toHaveCount(0)
  await expect(page.locator('.paper.root .prose a')).toHaveAttribute('href','https://example.org/thread')
  const other=await dshCapture(async()=>({text:'另一段讨论',title:'聊天'})).capture()
  await paste(page,pack(other!))
  await page.getByText('导入为节点').click()
  await expect(page.locator('.paper.child .prose')).toContainText('另一段讨论')
  expect(calls).toHaveLength(0)
})
