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
    assert.match(id,/^[QECINDFSRTPK]\d{2}$/);
    assert(!records.some(x=>x.id===id), '重复 '+id);
    const refs = lines.find(l=>l.startsWith('依据 '))?.slice(3).trim().split(/ +/) || [];
    const body=lines.filter(l=>!l.startsWith('依据 ')).join('\n').trim();
    assert(title && body && (refs.length || id==='Q01'),id);
    const revision=createHash('sha256').update(section.trim()).digest('hex').slice(0,12);
    const routes = [];
    if (id[0]==='P'){
      const row=body.split('\n').find(l=>l.startsWith('转场　'));
      for(const pair of row.slice(3).split(' ｜ ')){
        const [to,label]=pair.split(' ');
        assert(/^P\d\d$/.test(to) && label && !routes.some(e=>e.to===to),id+' 转场不全 '+pair);
        routes.push({to,label});
      }
      for(const key of ['画面','交互','验收'])assert(body.includes(key+'　'),id+key);
      assert(refs.some(k=>k[0]==='F'));
    }
    records.push({id,title,refs,body,file,revision,routes});
  }
}
const byId = new Map(records.map(n=>[n.id,n]));
// Hosted integrations open outside the notebook. All other states need a path from sign-in.
const reached = new Set(['P01','P18']);
for (const id of reached)for (const edge of byId.get(id).routes) reached.add(edge.to);
const canReturn = new Set(['P03']);
for (const id of canReturn)for (const n of records)if(n.routes.some(r=>r.to===id))canReturn.add(n.id);
for(const n of records.filter(r=>r.routes.length)){
  assert(reached.has(n.id),'界面无入口 '+n.id);
  assert(canReturn.has(n.id),'界面无法回到正文 '+n.id);
}
function ancestors(id,seen=new Set(),path=[]) {
  assert(byId.has(id), '链接缺失 '+id);
  assert(!path.includes(id),'循环 '+path.join('>'));
  if(seen.has(id))return seen;
  seen.add(id);
  for(const ref of byId.get(id).refs)ancestors(ref,seen,[...path,id]);
  return seen;
}
for (const sequence of byId.get('T13').body.matchAll(/P\d\d(?: → P\d\d)+/g)){
  const ids=sequence[0].split(' → ');
  for (let j=1;j<ids.length;j++)assert(byId.get(ids[j-1]).routes.some(t=>t.to===ids[j]),'断开 '+ids[j-1]+' → '+ids[j]);
}
for(const n of records){
  assert.equal(new Set(n.refs).size,n.refs.length,'重复引用 '+n.id);
  for(const route of n.routes)assert(byId.has(route.to),n.id+' 目标缺失 '+route.to);
  if(n.id[0]==='F')assert(records.some(x=>x.id[0]==='P'&&x.refs.includes(n.id)),n.id+' 无画面');
  const chain=[...ancestors(n.id)];
  for(const [,id] of n.body.matchAll(/\b([QECINDFSRTPK]\d\d)\b/g))assert(byId.has(id),id);
  if(n.id.startsWith('F')){
    for(const type of ['N','I','E','Q'])assert(chain.some(x=>x[0]===type),n.id+' 缺 '+type);
    assert.equal(byId.get('S06').body.split('\n').filter(l=>l.startsWith('|'+n.id+'|')).length,1,'缺失或重复的原案对照 '+n.id);
    const matrix=byId.get('T05');
    assert(matrix.refs.includes(n.id) && matrix.body.split('\n').some(l=>l.startsWith('|') && l.includes(n.id)),n.id+' 无测试');
  }
}
const areas=JSON.parse(read('map/areas.json'));
const ids=areas.flatMap(a=>a.slice(2).join(' ').split(' '));
assert.deepEqual(ids.sort(),records.map(n=>n.id).sort(),'地图必须覆盖全部节点且不重复');
for (const n of records) if (n.id.startsWith('P')) {
  assert(n.routes.every(r=>!r.label.includes('｜')),n.id+' 转场格式');
}
const data=JSON.stringify(records).replaceAll('<','\\u003c');
const page=read('map/page.html').replace('<!--BOARD-->',()=>read('map/graph.html')).replace('/*GRAPH*/',()=>read('map/case.js')+'\n'+read('map/graph.js')+'\n'+read('map/inspector.js')).replace('<!--SOURCE-->',()=>data).replace('/*AREAS*/[]',()=>JSON.stringify(areas));
assert(page.includes(data));
assert(!page.includes('阅读模式'));
console.log(areas.length,'个分区，',records.filter(n=>n.routes.length).length,'个界面状态，',records.reduce((count,n)=>count+n.routes.length,0),'条操作路径');
for(const file of ['map/graph.js','map/page.html','map/case.js','map/inspector.js']){
  for(const [,id] of read(file).matchAll(/\b([QECINDFSRTPK]\d\d)\b/g))assert(byId.has(id),'界面找不到条目 '+id);
}
if(process.argv.includes('--check'))assert.equal(read('GitBrain.html'),page,'请重新生成地图');
else writeFileSync('GitBrain.html',page);
console.log(records.length,'个条目，',records.reduce((s,r)=>s+r.refs.length,0),'条直接引用，', records.filter(n=>n.id.startsWith('F')).length,'项功能通过追溯检查');
