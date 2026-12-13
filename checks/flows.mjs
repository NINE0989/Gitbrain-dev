// Smoke tests against the single-file demo. Each case gets a clean browser context.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome'});
const errors=[];
try{
 for(const [width,height] of [[1280,800],[390,844],[640,400],[320,560]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:width<800,reducedMotion:width===640?'reduce':'no-preference'});
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>errors.push(String(e)));
  const b=name=>p.locator('[data-do="'+name+'"]').first().click();
  const at=s=>p.locator(s).first(), click=s=>at(s).click(),txt=s=>at(s).innerText();
  const sample=async name=>{await b('menu');await click('#dialog [data-do=demo]');await b('sample:'+name)};
  const mobile=width<=850;
  await p.goto(new URL('../index.html',import.meta.url).href);
  await p.fill('#prompt','保留 A');
  await b('context');await p.uncheck('[data-context="0"]');await b('contextDone');
  await b('blank');await p.fill('#prompt','空白 B');
  if(mobile){await b('noteOnly');await b('showBoth')}
  await b('context');assert.equal(await p.locator('[data-context]').count(),0);
  await b('contextDone');await b('blankEnd');
  assert.equal(await p.inputValue('#prompt'),'保留 A');
  await p.locator('.question').last().click();await click('.question');
  await b('context');assert(!await p.isChecked('[data-context="0"]'));await b('contextDone');
  if(!mobile){
    await b('chatOnly');await p.keyboard.press('Escape');assert(await at('.center').isVisible());
    const edit=p.locator('.edit').nth(1);await edit.focus();await p.keyboard.press('Home');
    await p.keyboard.down('Shift');for(let i=0;i<7;i++)await p.keyboard.press('ArrowRight');await p.keyboard.up('Shift');
    await b('explain');await b('runExplain');await p.waitForSelector('#fly [data-do^="direct:"]');
    await p.keyboard.press('Escape');assert((await txt('#sync')).includes('v3'));assert.equal(await p.inputValue('#prompt'),'保留 A');
  }
  await click('.pick');if(mobile)await b('collectMore');await click('.pick');
  for(const i of [0,1])await p.check('[data-take="'+i+'"]');
  await b('stitch');const value=await p.inputValue('#patchText');assert(value.includes('再用 softmax'));
  await p.fill('#patchText',value.replace('再用','缓解高维点积过大的问题，再用'));
  await b('later');await p.reload();if(mobile)await b('noteOnly');await b('resume');
  assert((await p.inputValue('#patchText')).includes('缓解高维'));
  await b('accept');assert((await txt('#sync')).includes('v4'));await click('.block .source');
  assert.equal(await p.locator('[data-do^="answerOf:"]').count(),2);
  await b('version:1');await b('restore:1');await b('doRestore');
  assert((await txt('#sync')).includes('v5'));assert.equal(await p.locator('.edit').count(),1);
  await b('menu');await b('export');const preview=await p.inputValue('#plain');
  assert(!preview.includes('示例回答'));const dl=p.waitForEvent('download');await b('download');
  assert.equal(readFileSync(await (await dl).path(),'utf8'),preview);
  await b('takeToHost');assert((await p.inputValue('#prompt')).endsWith(preview));
  if(!mobile){
   await sample('missing');assert.equal(await p.locator('[data-do=accept]').count(),0);
   await b('realign');await p.selectOption('#rebind',{index:1});await b('alignAfter');await b('accept');
   assert.equal(await txt('.edit'),'目录 · 缩放点积注意力');
   await sample('withdraw');assert((await txt('.patch')).includes('材料已变'));
   await sample('lost');await b('receipt');assert((await txt('#sync')).includes('v4'));
   await sample('conflict');await b('close');await p.reload();await b('drafts');await b('applyTitle');
   assert((await txt('#sync')).includes('v5'));assert((await txt('#sheet')).includes('softmax'));
   await sample('formula');await b('condition');await p.selectOption('#cmode','replace');
   await b('tryCond');await b('accept');for(let n=2;n>0;n--){await b('conditions');assert.equal(await p.locator('[data-do^="reviewPatch:"]').count(),n);await click('[data-do^="reviewPatch:"]');await b('accept')}
   assert((await txt('#sheet')).includes('16 ÷ 4 = 4'));
  }
  assert.deepEqual(errors,[]);await p.close();console.log('PASS',width,height)
 }
}finally{await browser.close()}
