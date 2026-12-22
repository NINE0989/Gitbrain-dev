import {test,expect} from '@playwright/test'
import katex from 'katex'
import {pack} from '@gitbrain/bridge'
import {selectedPageText} from '../apps/browser-extension/adapters/generic.ts'

const inline='x_i^2'
const fraction='\\frac{a_1}{b^2}'
const render=(tex:string,displayMode=false)=>katex.renderToString(tex,{displayMode})

test('a mixed selection keeps one editable TeX source per occurrence through import',async({page})=>{
  await page.goto('/')
  await page.setContent('<title>例题</title><p>忽略条件 '+render(inline)+' 和 '+render(inline)+
    '</p>'+render(fraction,true)+'<p>结尾忽略</p>')
  await page.addStyleTag({path:'node_modules/katex/dist/katex.min.css'})
  await page.evaluate(()=>{
    const paragraphs=document.querySelectorAll('p')
    window.getSelection()!.setBaseAndExtent(paragraphs[0]!.firstChild!,2,paragraphs[1]!.firstChild!,2)
  })
  const result=await page.evaluate(selectedPageText)
  expect(result?.text).toBe('条件 \\(x_i^2\\) 和 \\(x_i^2\\)\n\\[\\frac{a_1}{b^2}\\]\n结尾')
  await page.reload()
  await page.getByLabel('开启话题').focus()
  await page.evaluate(raw=>{
    const data=new DataTransfer()
    data.setData('text/plain',raw)
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}))
  },pack(result!).replace('\n','\r\n'))
  await expect(page.locator('dialog blockquote')).toHaveText(result!.text)
  await page.getByText('导入为新话题').click()
  const prose=page.locator('.paper.root .prose')
  await expect(prose.locator('.math-view .katex')).toHaveCount(3)
  await expect(prose.locator('.math-block .mfrac')).toHaveCount(1)
  await expect(prose.locator('annotation')).toHaveText([inline,inline,fraction])
})

test('dragging inside displayed math only expands a fully selected formula',async({page})=>{
  await page.setContent(render('x^2-y',true)+'<textarea>草稿</textarea>')
  await page.evaluate(()=>window.getSelection()!.selectAllChildren(document.querySelector('.katex-html')!))
  expect((await page.evaluate(selectedPageText))?.text).toBe('\\[x^2-y\\]')
  await page.evaluate(()=>window.getSelection()!.selectAllChildren(document.querySelector('.katex-html .mord.mathnormal')!))
  expect((await page.evaluate(selectedPageText))?.text).toBe('x')
  await page.locator('textarea').focus()
  expect(await page.evaluate(selectedPageText)).toBeNull()
})

test('ordinary text with no selected formula keeps native browser whitespace',async({page})=>{
  await page.setContent('<p>普通    文字</p>'+render(inline))
  await page.evaluate(()=>window.getSelection()!.selectAllChildren(document.querySelector('p')!))
  expect((await page.evaluate(selectedPageText))?.text).toBe('普通 文字')
})
