// Run only against an isolated dsh Web profile with a blank conversation.
// No model, files from a user's workspace, or real messages are needed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const log=process.env.GITBRAIN_TEST_LOG;
assert(log,'请指定隔离的 dsh Web 启动日志 GITBRAIN_TEST_LOG');
const address=readFileSync(log,'utf8').replaceAll('\0','').match(/http:\/\/127\.0\.0\.1:\d+\/\S*/g)?.at(-1);
assert(address,'找不到本机测试地址');
const output=resolve('output/playwright');
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome'});
const theme=process.argv.includes('--light')?'light':'dark';
try{
  const page=await browser.newPage({colorScheme:theme,viewport:{width:1360,height:854}});
  const sleep=n=>page.waitForTimeout(n), snap=name=>page.screenshot({path:resolve(output,theme+'-'+name+'.png')});
  const view=page.locator('[data-gitbrain]:visible').first(),at=s=>view.locator(s).first();
  const entry=page.locator('[data-gb-entry]').first(),composer=page.locator('[data-composer-input]').first();
  const el=action=>at('[data-do="'+action+'"]');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
  page.setDefaultTimeout(6300);
  await page.goto(address,{timeout:30000});
  await sleep(2300);
  const proceed=page.getByText('继续',{exact:true});
  if(await proceed.isVisible())await proceed.click();
  await sleep(1700);
  if(await page.getByText('开始使用',{exact:true}).isVisible())await page.keyboard.press('Escape');
  await entry.waitFor({state:'visible'});
  assert.equal((await composer.innerText()).trim(),'','请在空白会话运行');
  assert.equal(await page.locator('button[title="预览这条回答，可只取一句"]').count(),0);
  await composer.fill('请根据以下笔记出三道练习题。');
  const click=async (b,delay=380)=>{await b.click();await sleep(delay)};
  const cmd=(id,delay)=>click(el(id),delay);
  await click(entry,730);
  const workspace=process.env.GITBRAIN_TEST_DIRECTORY;
  if(workspace&&!await at('[data-example=update]').isVisible()){
    await cmd('menu');await cmd('settings');await cmd('gbFolder');
    await at('#gbFolderPath').fill(workspace+'-initial');await cmd('gbSwitch',750);
  }
  const demo=action=>click(at('[data-example="'+action+'"]'));
  await snap('start');
  await demo('update');
  await demo('cancel');
  await demo('update');
  await demo('save');
  await demo('edit');
  await at('.gb-paper textarea').fill('先试用，再决定。');
  await demo('save');
  await demo('undo');
  assert((await at('.gb-previous').innerText()).includes('插件'));
  await demo('undo');
  assert((await at('.gb-previous').innerText()).includes('网站'));
  await demo('own');
  await cmd('menu');await cmd('gbPaste');
  const quote=at('#gbQuote');
  await quote.fill('第一版先做网站。');
  await cmd('gbSave');
  await cmd('menu');await cmd('gbPaste');
  await quote.fill('先试用插件，网站暂缓。');
  await cmd('gbReplace');
  await cmd('gbSave');
  assert.equal(await at('.edit').innerText(),'先试用插件，网站暂缓。');
  await cmd('menu');await cmd('gbStore');await cmd('gbCommitLocal');
  assert(!await view.locator('.gb-foot').count());
  await cmd('gbUndo');
  assert.equal(await at('.edit').innerText(),'第一版先做网站。');
  assert.equal((await composer.innerText()).trim(),'请根据以下笔记出三道练习题。');
  await cmd('left');await cmd('gbLocal');await click(at('[data-do^="gbLoad:"]'));
  assert.equal(await at('.edit').innerText(),'先试用插件，网站暂缓。');
  await snap('simple');
  // The multi-answer sample remains a separate note.
  await cmd('left');await click(view.locator('#nav .docitem').filter({hasText:'Transformer'}).first().locator('[data-do^="doc:"]'));
  await snap('choose');
  await cmd('gbPick:0');await cmd('gbPick:1');
  assert.equal(await view.locator('.gb-choose[aria-pressed=true]').count(),2);
  await click(at('[data-do^="gbStitch:"]'));
  const patch=at('#patchText'),orig=await patch.inputValue();
  assert(orig.includes('softmax'));
  const revised=orig.replace('再用','让分数保持在稳定的尺度，再用');
  await patch.fill(revised);
  await snap('compose');
  const nav=page.locator('[data-gb-expand]');
  if(await nav.isVisible()){
    await click(nav,690);
    assert(await page.locator('[data-gb-library]').isVisible());
    await snap('library');
    await snap('expanded')
  }
  await click(at('.gb-return'),630);
  assert(!await view.isVisible());
  assert(await composer.isVisible());
  await click(entry,680);
  assert.equal(await patch.inputValue(),revised);
  await cmd('later');
  assert((await at('#sync').innerText()).includes('v3'));
  await cmd('resume');await cmd('peek');
  assert((await at('.gb-reading').innerText()).includes('下一节'));
  await cmd('peek');
  await cmd('accept',680);
  assert((await at('#sync').innerText()).includes('v4'));
  assert.equal(await view.locator('[data-do^=gbStitch]').count(),0);
  await cmd('source:4');
  assert.equal(await view.locator('.gb-proofline').count(),2);
  await snap('sources');
  await cmd('source:4');await cmd('menu');await cmd('export',600);
  assert((await at('.gb-print').innerText()).includes(revised));
  await snap('return');
  await cmd('gbAppend');await cmd('close');
  assert.equal((await composer.innerText()).trim(),'请根据以下笔记出三道练习题。');
  await cmd('gbAppend');await cmd('gbInsert',650);
  const result=await composer.innerText();
  assert(result.startsWith('请根据以下笔记出三道练习题。'));
  assert.equal(result.split(revised).length,2);
  assert.equal(await view.locator('[data-do=gbAppend]').count(),0);
  await click(at('.gb-return'),650);
  assert(!await view.isVisible());
  assert(await composer.isVisible());
  assert(!await page.locator('[data-gb-library]').count());
  if(workspace){
    // Only the isolated QA profile may set a destination. Subsequent runs
    // can start in a new, empty workspace without removing previous tests.
    await click(entry,550);
    await cmd('menu');await cmd('settings');await cmd('gbFolder');
    const field=at('#gbFolderPath'),old=await field.inputValue();
    assert(!/^C:/i.test(old));
    await field.fill('C:/GitBrain/NotAllowed');await cmd('gbSwitch',600);
    assert(await field.isVisible());assert((await at('#dialogNotice').innerText()).includes('C 盘'));
    await field.fill(workspace);await cmd('gbSwitch',600);
    await at('[data-example=own]').waitFor({state:'visible'});
    await demo('own');
    await cmd('menu');await cmd('settings');await cmd('gbFolder');
    await field.fill(old);await cmd('gbSwitch',650);
    await at('#sync').waitFor({state:'attached'});
    assert((await at('#sync').innerText()).includes('v4'));
    await cmd('menu');await cmd('settings');await cmd('gbFolder');
    await field.fill(workspace);await cmd('gbSwitch',650);
    assert((await at('#sync').innerText()).includes('v1'));
    console.log('PASS workspace switch, restore and C drive rejection');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',theme,'— open, select, revise, return, resume, preview, confirm v4, check origins and append');
}catch(error){
  console.error(String(error).replace(/https?:\S+/g,'[local address]').slice(0,600));process.exitCode=1
}finally{await browser.close()}
