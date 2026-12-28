import {test,expect} from '@playwright/test'
import type {AssistInput} from '@gitbrain/runtime'

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const image={name:'截图.png',mimeType:'image/png',buffer:png}
const notes={name:'附件.md',mimeType:'text/markdown',buffer:Buffer.from('本轮专用资料')}
const reply=JSON.stringify({delta:'## 收到\n\n材料分析'})+'\n{"done":true}\n'

test('home files reach first request, retry preserves them, subsequent prompts do not reuse them',async({page})=>{
  const calls:AssistInput[]=[]
  await page.route('**/api/assist',route=>{
    calls.push(route.request().postDataJSON())
    if(calls.length===1) return route.fulfill({status:400,json:{error:'请重试'}})
    return route.fulfill({body:reply})
  })
  await page.goto('/')
  const chooser=page.waitForEvent('filechooser')
  await page.getByLabel('添加附件').click()
  await (await chooser).setFiles([image,notes])
  await expect(page.locator('.attachment')).toHaveCount(2)
  await expect(page.getByLabel('开启话题')).toBeFocused()
  expect(calls).toHaveLength(0)
  await page.getByLabel('发送话题').click()
  await expect(page.getByRole('alert')).toContainText('请重试')
  await expect(page.locator('.attachment')).toHaveCount(2)
  await page.getByText('重试',{exact:true}).click()
  await expect(page.getByLabel('文稿正文')).toContainText('材料分析')
  expect(calls[0]?.attachments?.[0]?.data).toBe('data:image/png;base64,'+png.toString('base64'))
  expect(calls[0]?.attachments?.[1]?.data).toBe('本轮专用资料')
  expect(calls[1]?.attachments).toEqual(calls[0]?.attachments)
  await expect(page.locator('.attachment')).toHaveCount(0)
  const dock=page.getByLabel('继续话题')
  await dock.fill('继续')
  await dock.press('Enter')
  await expect.poll(()=>calls.length).toBe(3)
  expect(JSON.stringify(calls[2])).not.toMatch(/本轮专用资料|base64/)
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toMatch(/本轮专用资料|base64/)
})

test('selection can ask with an image; local answer supports tables',async({page})=>{
  let body:AssistInput|undefined
  await page.route('**/api/assist',route=>{
    body=route.request().postDataJSON()
    return route.fulfill({json:{answer:'|一|二|\n|---|---|\n|a|b|'}})
  })
  await page.goto('/#demo')
  await page.getByLabel('文稿正文').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Shift+End')
  const popup=page.getByRole('dialog',{name:'选区操作'})
  await popup.getByLabel('选择附件').setInputFiles(image)
  await expect(popup.locator('.attachment')).toHaveCount(1)
  await popup.getByLabel('指令').press('Enter')
  await expect(popup.locator('td')).toHaveCount(2)
  expect(body?.attachments?.[0]?.kind).toBe('image')
  expect(body?.action).toBe('selection')
})

test('failed question restores files on reopen and releases them when the retried answer arrives',async({page})=>{
  const calls:AssistInput[]=[]
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/api/assist',async route=>{
    calls.push(route.request().postDataJSON())
    if (calls.length===1) return route.fulfill({status:503,json:{error:'网络中断'}})
    if (calls.length===2) await gate
    await route.fulfill({json:{answer:'已收到材料'}})
  })
  await page.goto('/#demo')
  const body=page.getByLabel('文稿正文')
  await body.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Shift+End')
  const popup=page.getByRole('dialog',{name:'选区操作'})
  const field=popup.getByLabel('指令')
  const files=popup.locator('.attachment')
  await popup.getByLabel('选择附件').setInputFiles([image,notes])
  await expect(files).toHaveCount(2)
  await field.fill('检查附件')
  await field.press('Enter')
  await expect(popup.getByRole('alert')).toContainText('网络中断')
  const reopen=async()=>{
    await popup.getByLabel('关闭',{exact:true}).click()
    await body.locator('.branch-mark').first().click()
    await expect(files).toHaveCount(2)
    await expect(field).toHaveValue('检查附件')
  }
  try {
    await reopen()
    await popup.getByRole('button',{name:'重试'}).click()
    await expect.poll(()=>calls.length).toBe(2)
    await reopen()
    expect(calls[0]?.attachments).toHaveLength(2)
    expect(calls[1]?.attachments).toEqual(calls[0]?.attachments)
    expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toMatch(/本轮专用资料|base64/)
  } finally {release()}
  await expect(popup.locator('.response')).toContainText('已收到材料')
  await expect(files).toHaveCount(0)
  await expect(field).toHaveValue('')
  await field.fill('再问一次')
  await field.press('Enter')
  await expect.poll(()=>calls.length).toBe(3)
  expect(JSON.stringify(calls[2])).not.toMatch(/本轮专用资料|base64/)
})

test('other selections never inherit failed attachments and removing one prevents resending it',async({page})=>{
  const sent:AssistInput[]=[]
  await page.route('**/api/assist',route=>{
    sent.push(route.request().postDataJSON())
    return route.fulfill({status:503,json:{error:'网络中断'}})
  })
  await page.goto('/#demo')
  const body=page.getByLabel('文稿正文')
  await body.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Shift+End')
  const popup=page.getByRole('dialog',{name:'选区操作'})
  await popup.getByLabel('选择附件').setInputFiles([notes,image])
  await expect(popup.locator('.attachment')).toHaveCount(2)
  await popup.getByLabel('指令').fill('仅用于原句的问题')
  await popup.getByLabel('指令').press('Enter')
  await expect(popup.getByRole('alert')).toContainText('网络中断')
  await popup.getByLabel('关闭',{exact:true}).click()
  await body.locator('p').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+ArrowRight')
  await expect(popup).toBeVisible()
  await expect(popup.locator('.attachment')).toHaveCount(0)
  await expect(popup.getByLabel('指令')).toHaveValue('')
  await popup.getByLabel('关闭',{exact:true}).click()
  await body.locator('.branch-mark').first().click()
  await expect(popup.getByLabel('指令')).toHaveValue('仅用于原句的问题')
  await popup.getByLabel('移除 附件.md').click()
  await expect(popup.getByRole('alert')).toHaveCount(0)
  await popup.getByLabel('指令').press('Enter')
  await expect.poll(()=>sent.length).toBe(2)
  expect(sent[1]?.attachments?.map(f=>f.name)).toEqual(['截图.png'])
})

test('microphone cancel stops without uploading; stop submits PCM and only fills the draft',async({page})=>{
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const context=new AudioContext()
      const source=context.createOscillator()
      const out=context.createMediaStreamDestination()
      source.connect(out)
      source.start()
      await context.resume()
      return out.stream
    }
  })
  let requests=0,model=0
  await page.route('**/api/model',r=>r.fulfill({json:{ready:true,host:'api.deepseek.com'}}))
  await page.route('**/api/assist',r=>{model++;return r.fulfill({body:reply})})
  await page.route('**/api/transcribe',r=>{
    requests++
    const bytes=r.request().postDataBuffer()!
    expect(bytes.toString('ascii',0,4)).toBe('RIFF')
    expect(bytes.readUInt32LE(24)).toBe(16000)
    expect(bytes.length).toBeGreaterThan(6400)
    return r.fulfill({json:{text:'新的思路'}})
  })
  await page.goto('/')
  const mic=page.getByLabel('语音输入')
  await mic.click()
  await expect(page.getByLabel('结束录音并转写')).toBeVisible()
  await page.getByRole('button',{name:'取消'}).click()
  await expect(mic).toBeVisible()
  expect(requests).toBe(0)
  await page.getByLabel('开启话题').fill('已有')
  await mic.click()
  await expect(page.getByText(/1 秒 · 停止后转写/)).toBeVisible()
  await page.getByLabel('结束录音并转写').click()
  await expect(page.getByLabel('开启话题')).toHaveValue('已有 新的思路')
  await expect(page.getByLabel('开启话题')).toBeFocused()
  expect(requests).toBe(1)
  expect(model).toBe(0)
})

test('PDF text is read locally; files can be removed before sending',async({page})=>{
  const raw='%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>> endobj\n4 0 obj <</Length 45>> stream\nBT /F1 12 Tf 20 20 Td (PDF material) Tj ET\nendstream\nendobj\n5 0 obj <</Type/Font/Subtype/Type1/BaseFont/Helvetica>> endobj\ntrailer <</Size 6/Root 1 0 R>>\n%%EOF'
  let request:AssistInput|undefined
  await page.route('**/api/assist',r=>{request=r.request().postDataJSON();return r.fulfill({body:reply})})
  await page.goto('/#demo')
  await page.getByLabel('选择附件').setInputFiles([notes,{name:'file.pdf',mimeType:'application/pdf',buffer:Buffer.from(raw)}])
  await expect(page.locator('.attachment')).toHaveCount(2)
  await page.getByLabel('移除 附件.md').click()
  await page.getByLabel('发送并续写').click()
  await expect.poll(()=>request?.attachments).toEqual([{name:'file.pdf',kind:'text',data:'PDF material'}])
})
