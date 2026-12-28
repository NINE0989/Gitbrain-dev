import {test,expect,type Page} from '@playwright/test'
import {selectedPageText} from '../apps/browser-extension/adapters/generic.ts'
import {pack,unpack} from '@gitbrain/bridge'

async function fixture(page:Page,host='chatgpt.com') {
  // Local fixture only. Never connect to an account or load a live conversation.
  await page.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:
    '<title>代码例题</title><article data-message-author-role="assistant">'+
    '<div class="cm-editor"><div class="cm-content" contenteditable="true" style="white-space:pre">'+
    '<div>before</div><div><span>if</span> x &gt; 0:</div><div>    print(x)</div><div>after</div></div></div>'+
    '<div contenteditable="true" id="other">draft</div></article>'+
    '<form><div id="prompt-textarea" contenteditable="true"><code>draft</code></div></form>'+
    '<div data-message-author-role="user"><div class="cm-content" contenteditable="true">draft</div></div>'+
    '<pre><code>plain code</code></pre>'}))
  await page.goto('https://'+host+'/c/example?private=1#test')
}

for (const surface of ['assistant','detached']) test('ChatGPT '+surface+' code captures selected lines and preserves indentation',async({page})=>{
  await fixture(page)
  if (surface==='detached') {
    await page.evaluate(()=>{
      document.querySelector('article')!.removeAttribute('data-message-author-role')
      const code=document.querySelector('.cm-editor .cm-content')!
      code.setAttribute('role','textbox')
      code.setAttribute('aria-label','编辑代码')
    })
  }
  await page.evaluate(()=>{
    const lines=document.querySelectorAll('.cm-editor .cm-content > div')
    window.getSelection()!.setBaseAndExtent(lines[2]!.firstChild!,12,lines[1]!.firstChild!.firstChild!,0)
  })
  const value=await page.evaluate(selectedPageText)
  expect(value?.text).toBe('if x > 0:\n    print(x)')
  expect(unpack(pack(value!))).toEqual({version:1,title:'代码例题',text:value!.text,url:'https://chatgpt.com/c/example'})
})

test('prompt, user message, unrelated editor and lookalike domain stay excluded',async({page})=>{
  await fixture(page)
  for (const selector of ['#prompt-textarea','#other','[data-message-author-role="user"] .cm-content']) {
    await page.locator(selector).focus()
    await page.keyboard.press('Control+a')
    expect(await page.evaluate(selectedPageText)).toBeNull()
  }
  await page.locator('article').evaluate(node=>node.removeAttribute('data-message-author-role'))
  await page.locator('.cm-editor .cm-content').focus()
  await page.keyboard.press('Control+a')
  expect(await page.evaluate(selectedPageText)).toBeNull()
  await fixture(page,'chatgpt.com.example.org')
  await page.locator('.cm-editor .cm-content').focus()
  await page.keyboard.press('Control+a')
  expect(await page.evaluate(selectedPageText)).toBeNull()
  await page.evaluate(()=>{
    ;(document.activeElement as HTMLElement).blur()
    window.getSelection()!.selectAllChildren(document.querySelector('pre code')!)
  })
  expect((await page.evaluate(selectedPageText))?.text).toBe('plain code')
})
