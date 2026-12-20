import {test,expect,type Page} from '@playwright/test'
import {pack} from '@gitbrain/bridge'
import {pageAdapter} from '../apps/browser-extension/adapters/generic.ts'
import {dshCapture} from '../apps/dsh/selection.ts'

async function paste(page:Page,text:string) {
  await page.evaluate(text=>{
    const data=new DataTransfer()
    data.setData('text/plain',text)
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}))
  },text)
}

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
