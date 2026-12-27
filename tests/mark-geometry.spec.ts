import {expect,test} from '@playwright/test'

test('Chinese branch fill follows glyphs across sizes and wraps without changing line layout',async({page})=>{
  const quote='会同时探索几种方案'
  await page.addInitScript(text=>{
    const id=crypto.randomUUID()
    localStorage.setItem('gitbrain:branch:1:demo:'+id,JSON.stringify({id,text,from:1,to:1+text.length,
      before:'',after:'',updated:Date.now(),turns:[{question:'示例',answer:'答复'}]}))
  },quote)
  await page.goto('/#demo')
  const mark=page.locator('.paper.root .branch-mark')
  await expect(mark).toHaveText(quote)
  await page.mouse.move(0,0)
  await page.evaluate(()=>document.fonts.ready)
  for (const size of [16,20,28]) {
    await page.evaluate(px=>document.documentElement.style.setProperty('--reading-size',px+'px'),size)
    await expect(mark).toHaveCSS('font-size',size+'px')
    // Read the actual ink and fill rows, not the DOM rect of the larger font box.
    const png=await mark.screenshot({scale:'css'})
    const {height,imbalance}=await page.evaluate(async src=>{
      const img=new Image()
      img.src=src
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=img.width
      canvas.height=img.height
      const ctx=canvas.getContext('2d')!
      ctx.drawImage(img,0,0)
      const bg:number[]=[],ink:number[]=[]
      for (let y=0;y<img.height;y++) {
        const row=ctx.getImageData(0,y,img.width,1).data
        let yellow=0, dark=0
        for (let i=4;i<row.length-4;i+=4) {
          if (row[i]!>235 && row[i+1]!>210 && row[i+2]!<215) yellow++
          if (row[i]!<140) dark++
        }
        if (yellow>5) bg.push(y)
        if (dark>1) ink.push(y)
      }
      return {height:bg.length,imbalance:Math.abs((ink[0]!-bg[0]!)-(bg.at(-1)!-ink.at(-1)!))}
    },'data:image/png;base64,'+png.toString('base64'))
    expect(height).toBeGreaterThanOrEqual(size)
    expect(height).toBeLessThanOrEqual(Math.ceil(size*1.12)+1)
    expect(imbalance).toBeLessThanOrEqual(2)
  }
  const lines=await mark.evaluate(el=>{
    const p=el.closest('p')!
    p.style.width='6em'
    const rects=()=>Array.from(el.getClientRects(),r=>r.toJSON())
    const filled=rects()
    el.style.background='none'
    return {filled,plain:rects()}
  })
  expect(lines.filled.length).toBeGreaterThan(1)
  expect(lines.filled).toEqual(lines.plain)
})
