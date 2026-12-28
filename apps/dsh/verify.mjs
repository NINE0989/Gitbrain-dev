// Launch only the isolated trial. Never reuse normal dsh sessions or credentials.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium,expect} from '@playwright/test'

const out=join(import.meta.dirname,'dist','verification')
mkdirSync(out,{recursive:true})
const data=mkdtempSync(join(out,'run-'))
const live=process.argv.includes('--live')
// This isolated fixture bypasses the native Windows directory chooser.
// Data is created exclusively inside mkdtemp; no real profile is read.
const first=crypto.randomUUID(), second=crypto.randomUUID()
if(live){
  const root=join(data,'GitBrain','live-v02')
  const dir=join(root,'dsh','storages')
  mkdirSync(dir,{recursive:true})
  const now=new Date().toISOString()
  const workspace=title=>{
    const path=join(root,title)
    mkdirSync(path)
    return {title,path,sessionIds:[],createdAt:now,updatedAt:now}
  }
  writeFileSync(join(dir,'workspace.json'),JSON.stringify({
    unit:{name:'workspace',version:2},
    global:{initialized:true,workspaceIds:[first,second],defaultWorkspaceId:first,
      pinnedSessionIds:[],archivedSessionIds:[]},
    tables:{workspaces:{[first]:workspace('default-workspace'),[second]:workspace('项目乙')}}
  }),{flag:'wx'})
}
const began=performance.now()
const runner=spawn(process.execPath,[join(process.env.GITBRAIN_VERIFY_DIR||join(import.meta.dirname,'trial'),'start.mjs'),'--no-open',...live?['--live']:[]],{
  windowsHide:true,env:{...process.env,LOCALAPPDATA:data}})
const exit=once(runner,'exit')
let browser,page,frame
const clean=s=>s.replace(/token=\S+/g,'[redacted]').slice(0,730)
const shot=async name=>{await page.waitForTimeout(320);await page.screenshot({path:join(out,name+'.png')})}
const mode=process.argv.includes('--light')?'light':'dark'
const btn=(name,where=frame)=>where.getByRole('button',{name,exact:true}).first()
const errors=[]
const assists=[]
async function select(el,word){
  await el.hover()
  await page.waitForTimeout(500)
  const points=await el.evaluate((root,word)=>{
    const texts=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
    const nodes=[]
    while(texts.nextNode())nodes.push(texts.currentNode)
    const start=nodes.map(n=>n.nodeValue).join('').indexOf(word)
    if(start<0)return
    const range=document.createRange()
    let offset=0
    for(const node of nodes){
      const end=offset+node.length
      if(offset<=start && start<end)range.setStart(node,start-offset)
      if(offset<start+word.length && start+word.length<=end){
        range.setEnd(node,start+word.length-offset)
        break
      }
      offset=end
    }
    const rects=Array.from(range.getClientRects()).filter(r=>r.width>0)
    const a=rects[0], b=rects.at(-1)
    return [a.left+2,a.top+a.height/2,b.right-2,b.top+b.height/2]
  },word)
  if(!points)throw Error('Missing text: '+word)
  const box=await el.boundingBox()
  const local=await el.evaluate(e=>{const b=e.getBoundingClientRect();return [b.left,b.top]})
  const [x,y]=[box.x-local[0],box.y-local[1]]
  await page.mouse.move(x+points[0],y+points[1])
  await page.mouse.down()
  await page.mouse.move(x+points[2],y+points[3],{steps:5})
  await page.mouse.up()
}
try{
  runner.stderr.on('data',s=>console.log(clean(s.toString())))
  const url=await Promise.race([exit.then(()=>{throw Error('dsh trial failed to start')}),new Promise(ok=>{
    let data=''
    runner.stdout.setEncoding('utf8').on('data',part=>{
      data+=part
      const u=data.match(/http:\/\/127\.0\.0\.1:5488[02]\/\?token=\S+(?=\s)/)
      if(u)ok(u[0])
    })
  })])
  console.log('install and launch ms',Math.round(performance.now()-began))
  browser=await chromium.launch({channel:process.env.GITBRAIN_BROWSER||'msedge'})
  page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900},colorScheme:mode})
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{errors.push(clean(e.message));console.log('pageerror',clean(e.message))})
  page.on('console',m=>{if(m.type()==='error')console.log(clean(m.text()))})
  page.on('response',r=>{if(r.url().endsWith('/assist'))assists.push(r.status());if(r.url().endsWith('/api/assist'))errors.push('Unexpected Web assist');if(r.status()>=400)console.log(r.status(),clean(r.url()))})
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await btn('继续',page).click({timeout:15000}).catch(()=>{})
  const input=page.locator('[data-composer-input][contenteditable=true]').first()
  await input.waitFor()
  if(live){
    await btn('添加 API Key',page).waitFor()
    await page.keyboard.press('Escape')
    await btn('添加 API Key',page).waitFor({state:'hidden'})
  }
  const open=btn('GitBrain',page)
  await open.click()
  frame=page.frameLocator('iframe[title=GitBrain]')
  const prompt=frame.getByLabel('开启话题')
  await prompt.waitFor()
  await expect(frame.getByLabel('添加附件')).toHaveCount(0)
  await expect(frame.getByLabel('语音输入')).toHaveCount(0)
  await expect(frame.locator('.gb-model')).toContainText(live?'可能计费':'预设回答')
  const modeRoot=frame.locator('html')
  await expect(modeRoot).toHaveAttribute('data-mode',mode)
  const denied=await fetch(new URL('/api/gitbrain/model',url))
  expect([401,403]).toContain(denied.status)
  console.log('mode',mode,'unauthenticated',denied.status)
  if(!live){
    const info=await modeRoot.evaluate(async()=>await (await fetch('./model')).json())
    expect(info.provider).toBe('deepseek-official')
  }
  async function submit(){await btn('发送话题').click()}
  async function menu(){if(!await btn('收起侧边栏').isVisible())await btn('打开侧边栏').click()}
  async function settings(){await menu();await btn('设置').click()}
  if(live){
    // Never send a paid request in this test.
    await shot('live-home')
    await btn('空白写作').click()
    const doc=frame.locator('.paper.root .prose')
    await doc.fill('独立工作区的手写文稿')
    await btn('保存').click()
    await expect(btn('版本历史')).toContainText('v2')
    await btn('返回 dsh 聊天').click()
    await open.click()
    await expect(doc).toHaveText('独立工作区的手写文稿')
    const panel=page.locator('iframe[title=GitBrain]')
    await expect(panel).toHaveAttribute('data-workspace',first)
    await settings()
    await btn('画布备份').click()
    await btn('备份当前画布').click()
    await expect(frame.locator('.gb-archive')).toContainText('保存 1 个节点')
    await btn('关闭').click()
    await btn('返回 dsh 聊天').click()
    await page.getByText('项目乙',{exact:true}).first().hover()
    await page.getByLabel('在“项目乙”中新建会话',{exact:true}).first().click()
    await expect(btn('选择工作区',page)).toContainText('项目乙')
    await open.click()
    await expect(panel).toHaveAttribute('data-workspace',second)
    await prompt.waitFor()
    await menu()
    await expect(frame.locator('.gb-history a')).toHaveCount(1)
    await expect(frame.locator('.gb-history a')).toHaveAttribute('href','#demo')
    await settings()
    await btn('画布备份').click()
    await expect(frame.locator('.gb-archive')).toContainText('暂无备份')
    await btn('关闭').click()
    await btn('空白写作').click()
    await doc.fill('项目乙的文稿')
    await btn('保存').click()
    await expect(btn('版本历史')).toContainText('v2')
    await btn('返回 dsh 聊天').click()
    await page.getByText('默认工作区',{exact:true}).first().hover()
    await page.getByLabel('在“默认工作区”中新建会话',{exact:true}).first().click()
    await expect(btn('选择工作区',page)).toContainText('默认工作区')
    await open.click()
    await expect(panel).toHaveAttribute('data-workspace',first)
    await expect(doc).toHaveText('独立工作区的手写文稿')
    console.log('isolated projects A → B → A')
    expect(assists).toEqual([])
    expect(errors).toEqual([])
    console.log('live workspace · write, save and return without model requests')
  }else{
    {
      await prompt.fill('写一份试用条款，保留无障碍章节。')
      await submit()
      const original=frame.locator('.paper.root .prose')
      await expect(original).toContainText('键盘完成',{timeout:18000})
      await btn('保存').click()
      await expect(btn('版本历史')).toContainText('v2')
      await select(original,'七天')
      await frame.getByLabel('指令',{exact:true}).fill('如何计时？')
      await btn('发送').click()
      await btn('展开为节点').click()
      const branch=frame.locator('.paper.child')
      await expect(branch.locator('.prose')).toContainText('168 小时')
      const untouched='所有操作均可通过键盘完成。'
      const before=await original.innerText()
      for(const action of ['拒绝','接受']){
        await frame.getByTitle('适应全部节点').click()
        await branch.getByText('归并',{exact:true}).click()
        await expect(frame.getByLabel('收束结果').locator('.diff-add').first()).toContainText('168 小时')
        if(action==='拒绝')await shot('merge-'+mode)
        await frame.getByText(action,{exact:true}).click()
        if(action==='拒绝'){
          await expect(branch).toHaveCount(1)
          expect(await original.innerText()).toBe(before)
        }
      }
      await expect(branch).toHaveCount(1)
      await expect(branch.locator('.prose')).toContainText('168 小时')
      await expect(frame.getByLabel('收束结果')).toHaveCount(0)
      await expect(original).toContainText('168 小时')
      await expect(original.locator('p').filter({hasText:untouched})).toHaveText(untouched)
      await btn('保存').click()
      await expect(btn('版本历史')).toContainText('v3')
      await shot('accepted-'+mode)
      for(let i=0;i<3;i++){
        await btn('返回 dsh 聊天').click()
        await open.click()
        await expect(original).toContainText('168 小时')
        await expect(original).toContainText(untouched)
      }
      console.log('PRD merge reject + accept, preserved accessibility, reopen 3/3')
      await menu()
      await frame.getByTitle('返回首页').click()
      await prompt.waitFor()
    }
    await page.waitForTimeout(2100)
    await shot('home-'+mode)
    await page.setViewportSize({width:390,height:844})
    await expect(prompt).toBeInViewport()
    await expect(btn('发送话题')).toBeInViewport()
    await expect.poll(()=>modeRoot.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1)
    await shot('narrow-'+mode)
    await page.setViewportSize({width:1440,height:900})
    await page.emulateMedia({colorScheme:mode==='dark'?'light':'dark'})
    await expect(modeRoot).toHaveAttribute('data-mode',mode==='dark'?'light':'dark')
    await page.emulateMedia({colorScheme:mode})
    await expect(modeRoot).toHaveAttribute('data-mode',mode)
    await prompt.fill('校园夜间巴士要不要按需停靠？')
    const sent=performance.now()
    await submit()
    const root=frame.locator('.paper.root .prose')
    await expect(root).toContainText('图书馆',{timeout:18000})
    console.log('first visible passage ms',Math.round(performance.now()-sent))
    await expect(root).toContainText('站台按钮故障',{timeout:18000})
    await btn('保存').click()
    await expect(btn('版本历史')).toContainText('v2')
    await shot('board-'+mode)
    console.log('draft saved')
    await select(root,'按需停靠')
    await frame.getByLabel('指令',{exact:true}).fill('司机怎么做？')
    await btn('发送').click()
    await btn('展开为节点').waitFor()
    const mark=frame.locator('.paper.root .branch-mark').first()
    const assertMark=async()=>expect.poll(()=>mark.evaluate(el=>getComputedStyle(el).backgroundImage))
      .toContain(mode==='dark'?'rgb(73, 73, 73)':'rgb(222, 222, 222)')
    await assertMark()
    await shot('ask-'+mode)
    await btn('展开为节点').click()
    await expect(frame.locator('.paper.child .prose')).toContainText('司机')
    await shot('fork-'+mode)
    // A branch now lives on its paper. Check both the two-paper comparison
    // and the dynamically painted source text inside the actual plugin build.
    await frame.getByTitle('适应全部节点').click()
    const papers=frame.locator('.paper')
    await expect(papers).toHaveCount(2)
    const neutral=async (el,property)=>{
      const rgb=await el.evaluate((node,key)=>getComputedStyle(node)[key],property)
      const [r,g,b]=rgb.match(/[0-9]+/g).map(Number)
      expect([g,b]).toEqual([r,r])
      return r
    }
    await assertMark()
    for (const paper of [papers.first(),papers.last()]) {
      await paper.locator('.handle').click({modifiers:['Control']})
    }
    await frame.getByRole('toolbar',{name:'多选工具栏'}).getByText('并排阅读').click()
    const reading=frame.locator('.parallel-reading')
    await expect(reading.locator('.reading-col')).toHaveCount(2)
    expect(await neutral(reading,'backgroundColor')).toBe(mode==='dark'?33:255)
    await expect(reading).toContainText('司机')
    await shot('compare-'+mode)
    await btn('退出并排阅读').click()
    await expect(reading).toHaveCount(0)
    await page.keyboard.press('Escape')
    await settings()
    await btn('模型配置').click()
    await frame.locator('.gb-credits summary').click()
    await expect(frame.locator('.gb-credits')).toContainText('NINE0989')
    await expect(frame.locator('.gb-credits')).toContainText('Unburnt')
    await expect.poll(()=>modeRoot.evaluate(async()=>await (await fetch('./assets/THIRD-PARTY.txt')).text())).toContain('## katex')
    await shot('about-'+mode)
    await btn('画布备份').click()
    await btn('备份当前画布').click()
    await expect(frame.locator('.gb-archive')).toContainText('保存 2 个节点')
    await shot('backup-'+mode)
    await btn('恢复为副本').click()
    await btn('打开副本').waitFor()
    await btn('关闭').click()
    console.log('branch + backup + copy')
    await btn('返回 dsh 聊天').click()
    await input.fill('校园夜间巴士要不要按需停靠？')
    await page.waitForTimeout(400)
    await input.press('Enter')
    const source=page.getByText('建议保留图书馆',{exact:false}).last()
    await source.waitFor({timeout:20000})
    await btn('用这条回答打开 GitBrain',page).waitFor({state:'attached'})
    await page.waitForTimeout(1800)
    await input.fill('原来的草稿')
    await page.waitForTimeout(900)
    await select(source,'保留图书馆和宿舍区两个必停站')
    await btn('在 GitBrain 中打开',page).waitFor()
    await shot('selection-'+mode)
    const requests=assists.length
    await btn('在 GitBrain 中打开',page).click()
    await expect(frame.locator('.gb-review-excerpt')).toHaveText('保留图书馆和宿舍区两个必停站')
    await expect(frame.locator('.gb-format')).toHaveCount(0)
    await shot('review-'+mode)
    await btn('导入为节点').click()
    const imported=frame.locator('.paper.current .prose')
    await expect(imported).toHaveText('保留图书馆和宿舍区两个必停站')
    await expect(frame.locator('.paper')).toHaveCount(3)
    expect(assists.length).toBe(requests)
    await frame.getByTitle('居中当前节点并恢复比例').click()
    await select(imported,'两个必停站')
    await btn('带回 dsh 草稿').click()
    await frame.getByLabel('要带回的内容').fill('两个必停站，末班车仍停所有站。')
    await shot('return-'+mode)
    await btn('追加到草稿').click()
    await expect(input).toContainText('原来的草稿')
    await expect(input).toContainText('两个必停站，末班车仍停所有站。')
    await shot('draft-'+mode)
    // Keep the desktop's environment card (which can include a path) out of the demo.
    const composer=await input.boundingBox()
    await page.screenshot({path:join(out,'appended-'+mode+'.png'),clip:{
      x:Math.floor(composer.x)-16,y:Math.floor(composer.y)-16,
      width:Math.ceil(composer.width)+32,height:900-Math.floor(composer.y)-9}})
    console.log('selection + draft append')
    await source.hover()
    await btn('用这条回答打开 GitBrain',page).click()
    await expect(frame.locator('.gb-review-excerpt')).toContainText('图书馆闭馆后')
    await btn('取消').click()
    await expect(frame.locator('.paper')).toHaveCount(3)
    await expect(imported).toHaveText('保留图书馆和宿舍区两个必停站')
    expect(assists.length).toBe(requests)
    expect(errors).toEqual([])
    console.log('full answer + cancel + resume',assists)
    await frame.getByTitle('适应全部节点').click()
    await btn('收束').click()
    await frame.locator('.paper:not([data-picked=true])').first().getByLabel('选择节点').click()
    await frame.getByText('合成新节点',{exact:true}).click()
    await expect(frame.getByLabel('收束结果')).toContainText('试点建议')
    await frame.getByText('预览排版').click()
    await expect(frame.locator('.synth-rendered')).toContainText('试点建议')
    await shot('synthesis-'+mode)
    await frame.getByText('接受并新建').click()
    await expect(frame.locator('.paper')).toHaveCount(4)
    await expect(frame.locator('.paper.current .prose')).toContainText('试点建议')
    if(await btn('保存').isEnabled())await btn('保存').click()
    await expect(btn('保存')).toBeDisabled()
    await btn('返回 dsh 聊天').click()
    await source.hover()
    await btn('用这条回答打开 GitBrain',page).click()
    const destination=frame.locator('.gb-target select')
    const copy=await destination.locator('option').filter({hasText:'副本'}).getAttribute('value')
    await destination.selectOption(copy)
    await frame.getByLabel('按 Markdown 排版这条回答').uncheck()
    await btn('导入为节点').click()
    await expect(frame.locator('.paper.current .prose')).toContainText('图书馆闭馆后')
    await expect(frame.locator('.paper.current .prose')).toContainText('**谁最容易')
    await expect(frame.locator('.paper')).toHaveCount(3)
    await btn('返回 dsh 聊天').click()
    await source.hover()
    await btn('用这条回答打开 GitBrain',page).click()
    await destination.selectOption('')
    await expect(frame.getByLabel('按 Markdown 排版这条回答')).toBeChecked()
    await btn('导入为新话题').click()
    await expect(root).toContainText('图书馆闭馆后')
    await expect(root.locator('em').last()).toContainText('本地示例')
    const importedTitle=await frame.locator('.paper.root input.title').inputValue()
    if(importedTitle==='谁最容易错过末班车？')await expect(root).not.toContainText(importedTitle)
    else await expect(root.locator('strong').first()).toContainText('谁最容易')
    await expect(root).not.toContainText('**谁最容易')
    await expect(frame.locator('.paper')).toHaveCount(1)
    await page.setViewportSize({width:390,height:844})
    await page.waitForTimeout(400)
    for(const width of [320,390]){
      await page.setViewportSize({width,height:844})
      await expect(btn('打开侧边栏')).toBeInViewport()
      await expect(frame.getByRole('navigation',{name:'工作视图'}).getByRole('button',{name:/分支/})).toHaveCount(0)
      for(const name of ['画布','收束','返回 dsh 聊天','保存']){
        await expect(btn(name)).toBeInViewport({ratio:.95})
        expect(await btn(name).evaluate(el=>el.clientWidth)).toBeGreaterThan(24)
      }
      await btn('更多文稿工具').click()
      await expect(btn('导出 Markdown')).toBeInViewport({ratio:.95})
      await expect(btn('保存')).toBeInViewport({ratio:.95})
      await btn('收起文稿工具').click()
      await expect.poll(()=>frame.locator('header').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1)
    }
    await shot('narrow-board-'+mode)
    await expect(btn('保存')).toBeInViewport()
    await expect.poll(()=>frame.locator('header').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1)
    await select(root,'图书馆闭馆后')
    await btn('带回 dsh 草稿').waitFor()
    await shot('narrow-ask-'+mode)
    await btn('带回 dsh 草稿').click()
    await expect(btn('追加到草稿')).toBeEnabled()
    await shot('narrow-return-'+mode)
    await btn('取消').click()
    await expect(frame.getByLabel('要带回的内容')).toHaveCount(0)
    await expect(root).toContainText('图书馆闭馆后')
    expect(assists.length).toBe(requests+1)
    await page.setViewportSize({width:1440,height:900})
    await page.waitForTimeout(600)
    await page.keyboard.press('Escape')
    await root.click()
    await select(root,'按需停靠')
    await btn('关联知识点').click()
    const picker=frame.getByRole('dialog',{name:'关联知识点'})
    await picker.getByLabel('搜索知识点').fill('车载设备')
    await picker.locator('.point-option').filter({hasText:'车载设备'}).getByText('选这段').first().click()
    await picker.getByText('模型判断',{exact:true}).click()
    await expect(picker).toContainText('相互补充')
    await shot('relation-'+mode)
    await picker.getByText('建立双链').click()
    await expect(picker).toBeHidden()
    await menu()
    await btn('知识图谱').click()
    await expect(frame.locator('.knowledge-graph [data-edge]').first()).toBeVisible()
    await page.waitForTimeout(800)
    await btn('知识点').click()
    await expect(frame.locator('.knowledge-graph [data-node]')).toHaveCount(2)
    await page.waitForTimeout(600)
    await shot('graph-'+mode)
    expect(assists.length).toBe(requests+2)
    expect(errors).toEqual([])
    console.log('global synthesis + copy + new topic',assists)
  }
}catch(e){
  console.log(clean(String(e)))
  if(page){
    await shot('failure')
    console.log((await frame?.locator('body').innerText({timeout:900}).catch(()=>'')||'').slice(-460))
  }
  process.exitCode=1
}finally{
  await browser?.close()
  if(runner.exitCode===null)runner.stdin.end('\n')
  await exit
}
