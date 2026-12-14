import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const {parse,instruction}=runInNewContext(readFileSync(new URL('../src/graph-ai.js',import.meta.url),'utf8')+'\nIntelligence',{},{timeout:1000});
const node=key=>({key,title:'问题 '+key,role:'自定义角色',fields:[{text:'  一段文字 🍃 {"a":"b"}  '}]});
const link=(from,to)=>({from,to});
const proposal={nodes:['z','b','c','a'].map(node),
  links:[link('1','a'),link('2','b'),link('a','c'),link('b','c'),link('c','z'),link('a','z')],
  groups:[{title:'同层',members:['a','b']}]};
const json=JSON.stringify(proposal),out=parse(json,2);
assert.equal(typeof instruction,'string');
assert.equal(out.nodes.map(n=>n.key+n.level).join(' '),'b0 a0 c1 z2');
assert.equal(out.nodes[0].fields[0].style,'text');
assert.equal(out.nodes[0].fields[0].text,'一段文字 🍃 {"a":"b"}');
assert.equal(out.links[0].label,'');
assert.equal(out.links[0].from,'1');
assert.equal(out.groups[0].members.join(' '),'a b');
assert.equal(parse('\x60\x60\x60json\n'+json+'\n\x60\x60\x60',2).links.length,6);
const max=parse(JSON.stringify({nodes:Array.from({length:12},(_,i)=>node('n'+i))}));
assert.equal(max.nodes.length,12);
assert.equal(max.links.length+max.groups.length,0);
for(const change of [
  p=>p.nodes.push(node('a')),p=>p.nodes=[],p=>p.nodes=Array.from({length:13},(_,i)=>node('n'+i)),
  p=>p.nodes[0].level=1,p=>p.delete='1',p=>p.nodes[0].fields[0].style='script',
  p=>p.nodes[0].fields[0].call='alert()',p=>p.nodes[0].fields[0].text=' ',
  p=>p.nodes[0].fields[0].text='x'.repeat(4001),p=>p.nodes[0].role=1,
  p=>p.nodes.push(node('constructor')),p=>p.nodes.push(node('1')),
  p=>p.links.push(link('z','a')),p=>p.links.push(link('z','z')),
  p=>p.links.push(link('b','1')),p=>p.links.push(link('3','b')),p=>p.links.push(link('a','c')),
  p=>p.links.push(link('ghost','c')),p=>p.links.push(link('1','ghost')),
  p=>p.links.push(link('01','b')),p=>p.links.push(link(1,'b')),p=>p.links[0].action='update',
  p=>p.groups[0].members.push('a'),p=>p.groups[0].members.push('1'),
  p=>p.groups.push({title:'duplicate',members:['a']}),p=>p.groups[0].hidden=true
]){
  const p=structuredClone(proposal);change(p);
  assert.throws(()=>parse(JSON.stringify(p),2),String(change))
}
for(const raw of ['',null,{},'null',json.slice(0,-2),'解释'+json,'x'.repeat(80001),
  json.replace('{"nodes"','{"__proto__":{},"nodes"'),json.replace('{"nodes"','{"nod\\u0065s":[],"nodes"')])
  assert.throws(()=>parse(raw,2));
assert.throws(()=>parse(json,1));
assert.throws(()=>parse(json,-1));
console.log('PASS AI proposal topology, defaults, groups, references, malformed data and whitelist');
