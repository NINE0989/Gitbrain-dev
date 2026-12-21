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
