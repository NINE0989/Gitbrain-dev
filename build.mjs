import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read=p=>readFileSync(p,'utf8').replaceAll('\r','');
const js=['core','diagram','workspace','explore','review','library','motion','events'].map(n=>read('src/'+n+'.js')).join('\n');
const icons=read('src/icons.json');
const body='const host=null; const icons='+icons+';\n'+js;
new Function(body);
assert(!body.includes('</script>'));
const page=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none'">
<title>GitBrain · 个人学习笔记</title>
<!-- Lucide 0.468.0 / ${read('LICENSE-icons.txt')} -->
<style>${read('src/ui.css')}\n${read('src/adapt.css')}\n${read('src/stage.css')}</style></head>
<body><div id="app"></div><div id="fly"></div><dialog id="dialog"></dialog><div id="snack" role="status"></div><input type="file" hidden id="upload" accept=".json,application/json">
<script>(()=>{'use strict';
${body}
})();</script></body></html>
`;
if(process.argv.includes('--check'))assert(read('index.html')===page,'请重新生成 index.html');
else writeFileSync('index.html',page);
console.log('GitBrain standalone • '+Buffer.byteLength(page)+' bytes');
