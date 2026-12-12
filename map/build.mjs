import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const read = p => readFileSync(p,'utf8').replaceAll('\r','');
const records = [];
for(const file of readdirSync('research').filter(f=>f.endsWith('.md')).sort()) {
  for(const section of read('research/'+file).split(/^## /m).slice(1)) {
    const [head,...lines] = section.trim().split('\n');
    const [id,...label]=head.split(' ');
    const title=label.join(' ');
    assert.match(id,/^[QECINDFSRT]\d{2}$/);
    assert(!records.some(x=>x.id===id), '重复 '+id);
    const refs = lines.find(l=>l.startsWith('依据 '))?.slice(3).trim().split(/ +/) || [];
    const body=lines.filter(l=>!l.startsWith('依据 ')).join('\n').trim();
    assert(title && body && (refs.length || id==='Q01'),id);
    const revision=createHash('sha256').update(section.trim()).digest('hex').slice(0,12);
    records.push({id,title,refs,body,file,revision});
  }
}
const byId = new Map(records.map(n=>[n.id,n]));
function ancestors(id,seen=new Set(),path=[]) {
  assert(byId.has(id), '链接缺失 '+id);
  assert(!path.includes(id),'循环 '+path.join('>'));
  if(seen.has(id))return seen;
  seen.add(id);
  for(const ref of byId.get(id).refs)ancestors(ref,seen,[...path,id]);
  return seen;
}
for(const n of records){
  const chain=[...ancestors(n.id)];
  for(const [,id] of n.body.matchAll(/\b([QECINDFSRT]\d\d)\b/g))assert(byId.has(id),id);
  if(n.id.startsWith('F')){
    for(const type of ['N','I','E','Q'])assert(chain.some(x=>x[0]===type),n.id+' 缺 '+type);
    assert.equal(byId.get('S06').body.split('\n').filter(l=>l.startsWith('|'+n.id+'|')).length,1,'缺失或重复的原案对照 '+n.id);
    const matrix=byId.get('T05');
    assert(matrix.refs.includes(n.id) && matrix.body.split('\n').some(l=>l.startsWith('|') && l.includes(n.id)),n.id+' 无测试');
  }
}
const data=JSON.stringify(records).replaceAll('<','\\u003c');
const page=read('map/page.html').replace('<!--BOARD-->',()=>read('map/graph.html')).replace('/*GRAPH*/',()=>read('map/case.js')+'\n'+read('map/graph.js')).replace('<!--SOURCE-->',()=>data);
assert(page.includes(data));
for(const file of ['map/graph.js','map/page.html','map/case.js']){
  for(const [,id] of read(file).matchAll(/\b([QECINDFSRT]\d\d)\b/g))assert(byId.has(id),'界面找不到条目 '+id);
}
if(process.argv.includes('--check'))assert.equal(read('GitBrain.html'),page,'请重新生成地图');
else writeFileSync('GitBrain.html',page);
console.log(records.length,'个条目，',records.reduce((s,r)=>s+r.refs.length,0),'条直接引用，', records.filter(n=>n.id.startsWith('F')).length,'项功能通过追溯检查');
