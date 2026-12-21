import {build} from 'vite'
import {chromium,expect} from '@playwright/test'
import {resolve} from 'node:path'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

process.chdir(import.meta.dirname)
const out=resolve('../dist/promo')
await mkdir(out,{recursive:true})
const bundle=await build({configFile:false,envDir:false,publicDir:false,logLevel:'error',
  build:{write:false,minify:true,lib:{entry:resolve('showcase.mjs'),name:'showcase',formats:['iife']},
    rolldownOptions:{external:['react','react/jsx-runtime']}}})
const {code,imports}=bundle[0].output[0]
if(imports.length)throw Error('Unexpected showcase dependency')
let html=(await readFile('index.html','utf8')).replace('/*@logic@*/',()=>code.replaceAll('</script','<\\/script'))
for(const name of ['board','ask','fork','synthesis','return','appended']){
  const png=await readFile('../dist/verification/'+name+'-dark.png')
  html=html.replace('@'+name+'@','data:image/png;base64,'+png.toString('base64'))
}
const pageFile=resolve(out,'GitBrain.html')
await writeFile(pageFile,html)
const browser=await chromium.launch({channel:process.env.GITBRAIN_BROWSER||'msedge'})
try{
  const page=await browser.newPage({viewport:{width:1080,height:1440},locale:'zh-CN',reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.emulateMedia({media:'print'})
  await page.goto(pathToFileURL(pageFile).href)
  await expect(page.locator('#toggle')).toHaveText('播放动效')
  await page.waitForFunction(()=>document.querySelector('canvas').width>300)
  await page.locator('main').screenshot({path:resolve(out,'GitBrain.png')})
  await page.emulateMedia({media:'screen',reducedMotion:'no-preference'})
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900})
    await expect(page.locator('#toggle')).toHaveText('暂停动效')
    await page.screenshot({path:resolve(out,'demo-'+width+'.png'),fullPage:true})
    for(const button of await page.locator('nav button').all()){
      await button.click()
      await expect(page.locator('figure:visible')).toHaveCount(1)
      expect(await page.locator('figure:visible img').first().evaluate(el=>el.naturalWidth)).toBe(1440)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    }
    await expect(page.locator('.proof img')).toBeVisible()
    if(width===390)await page.locator('figure:visible').screenshot({path:resolve(out,'return-preview.png')})
    await page.locator('figure:visible .zoom').last().click()
    await expect(page.locator('#photo')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.locator('#try').click()
    await expect(page.locator('#guide')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.locator('nav button').nth(2).click()
    await page.evaluate(()=>scrollTo(0,0))
  }
  expect(errors).toEqual([])
  console.log('Showcase built and checked at 1440, 390 and 320 px')
} finally {await browser.close()}
