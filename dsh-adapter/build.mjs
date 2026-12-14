// Turn the already self-contained prototype into a local dsh Web bundle.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n','\n');
const demo = read('example.js'), demoCSS = read('example.css');
const offline = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';base-uri 'none';form-action 'none'">
<title>GitBrain · 把新决定记下来</title>
<style>html,body,#demo{height:100%;width:100%;margin:0}html{color-scheme:light dark}${demoCSS}</style>
<div id="demo"></div><script>${demo}
decisionExample(document.getElementById('demo'),{standalone:true});</script></html>
`;
const demoURL=new URL('../preview/first-try.html',import.meta.url);
if (!process.argv.includes('--check')) writeFileSync(demoURL,offline);
assert.equal(read('../preview/first-try.html'),offline);
const html = read('../index.html');
assert(/<!doctype html>/i.test(html) && /<\/html>/i.test(html), '先生成单文件 index.html');
const csp = html.match(/<meta\b[^>]*content-security-policy[^>]*>/i)?.[0] || '';
assert(/default-src\s+'none'/i.test(csp) && !/https?:/i.test(csp), '请检查原型的离线内容安全策略');
const id = 'dsh-gitbrain-prototype';
const manifest = {
  name: id, version: '0.7.0', private: true,
  description: 'GitBrain · 摘录会话、整理笔记和追问（小组体验版）',
  type: 'module', main: './host.js',
  engines: { dsh: '0.3.0-rc.1' },
  exports: {
    '.': './host.js', './client': './client.js',
    './package.json': './package.json', './cordis.patch.yml': './cordis.patch.yml'
  },
  dsh: {
    manifestVersion: 1,
    bundle: { patch: './cordis.patch.yml' },
    client: { platform: 'web', inject: ['@deepseek-ai/dsh-client-connection','@deepseek-ai/dsh-client-ui-sidebar-right','@deepseek-ai/dsh-client-ui-renderer','@deepseek-ai/dsh-client-ui-conversation','@deepseek-ai/dsh-api-session-controller'] }
  }
};
// The same notebook runs inside a scoped root. The conversation example is only shown on demand.
const sheet = html.split('<style>')[1].split('</style>')[0].replaceAll(':root',':host')
  .replaceAll('@media(max-width:', '@container(max-width:');
const mount = html.split('<body>')[1].split('<script>')[0];
const js = html.split('const host=null; ')[1].split('\n})();</script>')[0];
const client = read('client.template.js')
  .replace('__GB_BRIDGE__',()=>read('client-bridge.js'))
  .replaceAll('__PACKAGE_ID__', JSON.stringify(id))
  .replace('__GB_COMPONENT__',()=>JSON.stringify('<style>'+sheet+read('native.css')+demoCSS+'</style>'+mount))
  .replace('__GB_NATIVE__',()=>demo+'\n'+read('session.js'))
  .replace('__GB_SCRIPT__',()=>js
    .replace(/^try\{if\(host\)throw Error\(\);saved=localStorage\..*$/m,'storage=false;')
    .replace(/^ try\{if\(host\)throw Error\(\);localStorage\..*$/m,'')
    .replace(/function download\(name,text,type='text\/plain'\)\{[\s\S]*?\n\}/,'function download(name,text,type){return writeBackup(name,text,type)}'));
assert(!/\b(?:localStorage|sessionStorage)\b/.test(client));
assert(client.includes('return writeBackup(name,text,type)'));
new Function(client);
const files = {
  'package.json': JSON.stringify(manifest, null, 2) + '\n',
  'LICENSE-icons.txt': read('../LICENSE-icons.txt'),
  'host.js': read('host.js'),
  'cordis.patch.yml': '- insert:\n    - id: gitbrain-prototype\n      name: ' + id + '\n',
  'client.js': client
};

// Test the registration contract on a fake host. Do not start dsh or execute page scripts.
let row, type;
runInNewContext(client, {window:{__ModuleLoader__:{load:value=>{row=value}}}});
assert.equal(row.id,id);
const plugin=row.factory(name=>{
  assert.equal(name,'react');
  return {createContext:()=>null,createElement:(tag,props)=>({tag,props})};
});
const dispose=[],entries=new Map();
plugin.apply({
  effect:fn=>dispose.push(fn()),
  sidebarRightTabs:{register(def){type=def;return ()=>{type=null}}},
  slots:{
    inject(name,fn){dispose.push(fn())},
    register(def,component){entries.set(def.name,component);return ()=>entries.delete(def.name)}
  }
});
assert.equal(type.id,id);
assert(entries.get('conversation.hero.frame') && entries.get('conversation.input.left'));
assert(type.keepMounted && entries.get('sidebar.right.pane.tab'));
assert(entries.get('conversation.chat.assistant-actions'));
assert(entries.get('conversation.chat.selection-actions'));
assert(client.includes('attachShadow')&&!client.includes('srcDoc:'));
for(const fn of dispose.reverse())fn();
assert(type===null&&!entries.size);

const check = process.argv.includes('--check');
if (!check) mkdirSync(new URL('./package/', import.meta.url), {recursive: true});
for (const [name, text] of Object.entries(files)) {
  const path = './package/' + name;
  if (!check) writeFileSync(new URL(path, import.meta.url), text);
  assert(read(path) === text, path + ' 与源码不一致，请重新构建');
}
console.log('GitBrain · 主视图、侧栏、摘句、卸载和包一致性通过（模拟宿主）');
