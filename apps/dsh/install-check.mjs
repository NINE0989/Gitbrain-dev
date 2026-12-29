// Exercise the normal plugin manager with the local ZIP or a trusted, public
// --url=https://.../dsh-gitbrain-0.3.3.tgz. Keep the exact release tarball
// in dist/ to verify pnpm's integrity record before enabling the plugin.
// Local HTTP is for tests only.
// --reinstall moves the local folder or uses the same public tarball again.
// No login, personal profile, developer tools on the host PATH or paid calls.
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

const source = import.meta.dirname
function installUrl(){
  const args=process.argv.slice(2).filter(a=>a!=='--reinstall')
  if(!args.length)return
  if(args.length!==1 || !args[0].startsWith('--url='))throw Error('Usage: install-check.mjs [--reinstall] [--url=https://...tgz]')
  const input=args[0].slice(6)
  const url=URL.parse(input)
  const local=url?.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)
  if(!url || (!local&&url.protocol!=='https:') || url.username || url.password ||
      /[#?\s]/.test(input) || !/\.(tgz|tar\.gz)$/i.test(url.pathname)){
    throw Error('Expected a public HTTPS .tgz URL without credentials, query or fragment')
  }
  return url.href
}
const remote=installUrl()
const installTimeout=180000

const meta = JSON.parse(readFileSync(join(source, 'plugin/package.json'), 'utf8'))
const tarball=join(source,'dist',meta.name+'-'+meta.version+'.tgz')
if(remote&&!existsSync(tarball))throw Error('Copy the exact release tarball to apps/dsh/dist/ before checking a URL')
const expectedIntegrity=remote&&'sha512-'+createHash('sha512').update(readFileSync(tarball)).digest('base64')
const name = 'GitBrain-dsh-' + meta.version
const archive = resolve(source, '../../output', name, name + '.zip')
const app = resolve(process.env.GITBRAIN_DSH_DIR || 'D:/DSH')
const exe = join(app, 'DeepSeek Harness.exe')
const cli = join(app, 'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js')
const port = '54921', profile = 'gb-install'
const root = mkdtempSync(join(process.env.GITBRAIN_TEST_TEMP || tmpdir(), 'gb-install-'))
const data = join(root, 'dsh'), work = join(root, 'workspace'), unpack = join(root, '完整解压 #1')
const config = join(data, 'profiles', profile)
const manifest = () => JSON.parse(readFileSync(join(config, 'package.json'), 'utf8'))
const env = {
  SystemRoot:process.env.SystemRoot, ComSpec:process.env.ComSpec, PATHEXT:process.env.PATHEXT,
  PATH:[join(process.env.SystemRoot,'System32'),process.env.SystemRoot].join(';'),
  TEMP:join(root,'temp'),TMP:join(root,'temp'),USERPROFILE:root,HOME:root,
  APPDATA:join(root,'roaming'),LOCALAPPDATA:join(root,'local'),DSH_HOME:data,ELECTRON_RUN_AS_NODE:'1'
}
for(const dir of [env.TEMP, env.APPDATA, env.LOCALAPPDATA, data, work, unpack]) mkdirSync(dir)
console.log('Isolated installation evidence:', root)
const tar = join(process.env.SystemRoot,'System32','tar.exe')
if(!remote)execFileSync(tar, ['-xf',archive,'-C',unpack], {cwd:work,env,windowsHide:true})
const directory = join(unpack,'GitBrain')
if(!remote)expect(JSON.parse(readFileSync(join(directory,'package.json'),'utf8'))).toEqual(meta)
function run(...args){
  try{return execFileSync(exe,[cli,...args],{cwd:work,env,windowsHide:true,timeout:60000,encoding:'utf8'})}
  catch(error){throw Error('dsh setup failed: '+(error.code||error.status||'unknown'))}
}
const runtime=run('--version').trim()
console.log('dsh',runtime)
// Exercise the actual manager's engines.dsh resolver, including prereleases.
console.log('Plugin requires',meta.engines.dsh)
run('--profile',profile,'--from-default-profile','web','--dump-config')
expect(manifest().dependencies?.[meta.name]).toBeUndefined()
// A Web profile without an account can start without any workspace.
// Emulate the user's folder selection with a single empty test workspace.
const workspaceId=crypto.randomUUID(), now=new Date().toISOString()
mkdirSync(join(data,'storages'),{recursive:true})
writeFileSync(join(data,'storages','workspace.json'),JSON.stringify({
  unit:{name:'workspace',version:2},
  global:{initialized:true,workspaceIds:[workspaceId],defaultWorkspaceId:workspaceId,
    archivedSessionIds:[],pinnedSessionIds:[]},
  tables:{workspaces:{[workspaceId]:{title:'试用项目',path:work,sessionIds:[],createdAt:now,updatedAt:now}}}
}),{flag:'wx'})

let host,browser,page
const shot = n => page.screenshot({path:join(root,n+'.png')})
const button = name => page.getByRole('button',{name,exact:true}).first()
const clean = s=>s.replace(/(?:https?|file):\/\/[^\s]+/gi,'[url]').replace(/token=\S+/gi,'[redacted]').slice(-400)
function failureCodes(){
  const logs=join(config,'.plugin-manager','logs')
  if(!existsSync(logs))return []
  const codes=new Set()
  for(const item of readdirSync(logs)){
    const file=join(logs,item,'pnpm.log')
    if(!existsSync(file))continue
    const log=readFileSync(file,'utf8')
    for(const m of log.matchAll(/\b(ERR_PNPM_[A-Z0-9_]+|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EACCES|EPERM|ENOSPC|ERR_TLS_[A-Z_]+|HTTP [45]\d\d)\b/g))codes.add(m[1])
  }
  return [...codes]
}
function confirmPackage(){
  const file=join(config,'node_modules',meta.name,'package.json')
  if(!existsSync(file))throw Error('No installed package with the expected name')
  const found=JSON.parse(readFileSync(file,'utf8'))
  expect(found.engines?.dsh).toBe(meta.engines.dsh)
  if(found.name!==meta.name || found.version!==meta.version)throw Error('Unexpected installed identity or version')
  if(remote){
    if(manifest().dependencies[meta.name]!==remote)throw Error('Installed source differs from the requested URL')
    // This fresh profile has exactly one dependency. Refuse an old or replaced
    // artifact even if the name and version still match the release metadata.
    const lock=readFileSync(join(config,'pnpm-lock.yaml'),'utf8')
    const hashes=[...lock.matchAll(/\bintegrity:\s*(sha512-[A-Za-z0-9+/=]+)/g)]
    if(hashes.length!==1 || hashes[0][1]!==expectedIntegrity)throw Error('Tarball SHA-512 does not match the local release. Plugin not enabled.')
    console.log('Verified downloaded tarball SHA-512 against dist/')
  }
}
async function waitForInstallation(){
  const result=page.getByText(/^(立即启用|插件安装失败|版本不兼容|无法获取插件信息)$/).last()
  await result.waitFor({timeout:installTimeout})
  if(await result.innerText()!=='立即启用')throw Error('Plugin manager refused to install the requested package')
  confirmPackage()
  return result
}
async function useDefaultSource(){
  // rc.5 may preselect a regional mirror after the first installation.
  const toggle=page.getByRole('button',{name:/^安装源/}).first()
  await toggle.waitFor()
  if(!/默认安装源|npm 官方源/.test(await toggle.innerText())){
    await toggle.click()
    const registry=page.getByRole('radio',{name:/registry\.npmjs\.org/})
    await registry.click()
    if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click()
  }
  await expect(toggle).toContainText(/默认安装源|npm 官方源/)
  console.log('Registry: default (registry.npmjs.org)')
}
function launch(){
  host=spawn(exe,['--import',pathToFileURL(join(source,'trial/lifetime.mjs')).href,cli,
      '--profile',profile,'--no-open','--host','127.0.0.1','--port',port],
      {cwd:work,env,windowsHide:true,stdio:['ignore','pipe','pipe','ipc']})
  host.stderr.resume()
  return new Promise((ok,fail)=>{
    let buffer=''
    const timer=setTimeout(()=>fail(Error('dsh startup timed out')),60000)
    host.once('error',e=>{clearTimeout(timer); fail(e)})
    host.once('exit',code=>{clearTimeout(timer); fail(Error('dsh exited: '+code))})
    host.stdout.on('data',s=>{
      buffer=(buffer+s).slice(-8192)
      const m=buffer.match(/http:\/\/127\.0\.0\.1:54921\/\?token=\S+(?=\s)/)
      if(m){clearTimeout(timer);ok(m[0])}
    })
  })
}

try{
  browser=await chromium.launch({channel:process.env.GITBRAIN_BROWSER||'msedge'})
  page=await browser.newPage({locale:'zh-CN',colorScheme:'dark',viewport:{width:1440,height:900}})
  page.setDefaultTimeout(20000)
  let spec=remote
  if(!remote){
    // Inspect what Install.html copies without touching the user's clipboard.
    await page.addInitScript(()=>{
      if(location.protocol==='file:')Object.defineProperty(navigator,'clipboard',{value:{writeText:value=>window.copiedPath=value}})
    })
    await page.goto(pathToFileURL(join(unpack,'Install.html')).href)
    for(const width of [1440,390,320]){
      await page.setViewportSize({width,height:900})
      await page.emulateMedia({colorScheme:width===1440?'dark':'light'})
      await expect(page.locator('#path')).toHaveValue(directory)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
      await page.screenshot({path:join(root,'guide-'+width+'.png'),fullPage:true})
    }
    await page.locator('#copy').click()
    spec=await page.evaluate(()=>window.copiedPath)
    expect(spec).toBe(directory)
    await page.setViewportSize({width:1440,height:900})
    await page.emulateMedia({colorScheme:'dark'})
  }
  const url=await launch()
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await button('继续').click({timeout:30000})
  await page.locator('[data-composer-input]').first().waitFor()
  await button('添加 API Key').waitFor()
  await page.keyboard.press('Escape')
  await button('添加 API Key').waitFor({state:'hidden'})
  await button('插件').click()
  await button('添加插件').click()
  const field=page.getByPlaceholder(/dsh-plugin-whale|dsh-/).last()
  await field.fill(spec)
  await useDefaultSource()
  await shot(remote?'url':'directory')
  const start=performance.now()
  await button('安装').click()
  const result=await waitForInstallation()
  await shot('installed')
  console.log('Install ms',Math.round(performance.now()-start))
  await result.click()
  async function openPanel(){
    // 0.4 also lists the plugin in the manager with the same accessible name.
    const sidebar=page.getByText('GitBrain',{exact:true}).first()
    await expect.poll(async()=> (await sidebar.boundingBox())?.x??1440,{timeout:35000}).toBeLessThan(280)
    await sidebar.click()
    await page.frameLocator('iframe[title=GitBrain]').locator('body').waitFor({timeout:12000})
  }
  await page.keyboard.press('Escape')
  await openPanel()
  const frame=page.frameLocator('iframe[title=GitBrain]')
  await frame.getByLabel('开启话题').waitFor()
  await shot('home')
  expect(manifest().dsh.profile.bundles).toContain(meta.name)
  expect(existsSync(join(config,'node_modules',meta.name,'package.json'))).toBe(true)
  console.log('Enabled, panel ready:',meta.name,meta.version,remote?'from '+new URL(remote).host:'from extracted folder')
  if(remote){
    await frame.getByRole('button',{name:'打开侧边栏'}).first().click()
    await frame.getByRole('button',{name:'设置',exact:true}).first().click()
    await frame.getByRole('button',{name:'插件更新'}).click()
    const updates=frame.locator('.gb-updates')
    await expect(updates).toContainText('当前已是最新版',{timeout:20000})
    await shot('updates')
    await frame.getByRole('button',{name:'关闭',exact:true}).click()
    console.log('Public version check succeeded')
  }
  if(process.argv.includes('--reinstall')){
    const saved = '在新目录安装后应能找回这份文稿。'
    await frame.getByRole('button',{name:'空白写作',exact:true}).click()
    await frame.locator('.paper.root .prose').fill(saved)
    await frame.getByRole('button',{name:'保存',exact:true}).first().click()
    await expect(frame.getByRole('button',{name:'版本历史'}).first()).toContainText('v2')
    await frame.getByRole('button',{name:'返回 dsh 聊天',exact:true}).first().click()
    await button('插件').click()
    await page.getByText('GitBrain',{exact:true}).nth(1).click()
    if(runtime.startsWith('0.4.')){
      const disable=page.getByText('停用插件',{exact:true}).first()
      await disable.waitFor()
      const menu=disable.locator('xpath=following::button[1]')
      console.log('Manager menu:',await menu.getAttribute('aria-label'))
      await menu.click()
      await page.getByText(/^卸载/).last().waitFor()
    }
    await shot('details')
    await page.getByText(/^卸载/).last().click()
    await page.getByRole('button',{name:'卸载',exact:true}).last().click()
    await expect.poll(()=>manifest().dependencies?.[meta.name],{timeout:45000}).toBeUndefined()
    await page.keyboard.press('Escape')
    const upgrade=join(root,'新版目录')
    mkdirSync(upgrade)
    if(!remote)execFileSync(tar,['-xf',archive,'-C',upgrade],{cwd:work,env,windowsHide:true})
    await button('添加插件').click()
    await field.fill(remote||join(upgrade,'GitBrain'))
    await useDefaultSource()
    await button('安装').click()
    const reinstalled=await waitForInstallation()
    await reinstalled.click()
    await openPanel()
    if(!await frame.locator('.paper.root .prose').isVisible()) {
      await frame.locator('.paper.root .prose,.gb-continue').first().waitFor()
      if(await frame.locator('.gb-continue').isVisible()) await frame.locator('.gb-continue').click()
    }
    await expect(frame.locator('.paper.root .prose')).toContainText(saved)
    await shot('reinstalled')
    console.log('Reinstalled. Saved document preserved.')
  }
}catch(error){
  if(page){
    await shot('failure').catch(()=>{})
    const details=await page.locator('body').innerText({timeout:1000}).catch(()=>'')
    const summary=details.match(/插件安装失败|无法连接插件源|未找到相关插件|版本不兼容|插件安装中|已安装|立即启用|未找到插件|正在检查|安装完成|启用失败/g)
    console.error('Last installer state:',summary?.at(-1)??'unknown')
    const codes=failureCodes().join(', ')
    console.error('Package manager:',codes||'No error codes reported')
    if(/未找到相关插件/.test(details)||/FETCH_40[134]/.test(codes))console.error('Check public access to the package URL and use the default source.')
    if(/正在检查|插件安装中|无法连接插件源/.test(details)||/ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ERR_TLS|FETCH_5/.test(codes)){
      console.error('Check DNS, HTTPS and access to both the tarball host and npm registry.')
    }
  }
  console.error(clean(String(error)))
  process.exitCode=1
}finally{
  await browser?.close()
  if(host?.connected)host.disconnect()
}
