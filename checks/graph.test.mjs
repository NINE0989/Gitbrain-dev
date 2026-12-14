import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const {resolve,payload,valid,intersect}=runInNewContext(
  readFileSync(new URL('../src/graph.js',import.meta.url),'utf8')+'\nLogic',{},{timeout:1000});
const make=id=>({id,kind:'note',rev:1,title:'title_'+id,time:1,x:0,y:0,
  parts:[{id:'p1',text:'正文_'+id+' 细节',type:'quote'},{id:'p2',text:'SECOND_'+id,type:'text'}]});
const link=(from,to)=>({id:from+'_'+to,from,to,cut:false});
const graph={nodes:['A','B','C','D'].map(make),edges:[link('A','B'),link('B','C'),link('A','D')],
  groups:[{id:'one',members:['A','D'],title:'group',folded:true}]};
const path=(g=graph,sel=[{id:'C'}])=>resolve(g,sel,true);
const ids=rows=>rows.map(r=>r.id).join(',');
const prompt=rows=>payload(rows,'题目');
assert(valid(graph));
assert.equal(ids(path()),'A,B,C');
assert.equal(ids(resolve(graph,[{id:'C'}],false)),'C');
assert.equal(prompt([]),'题目');
assert(prompt(path()).includes('title_B'));
assert(!prompt(path()).includes('SECOND_D'));
assert(path()[2].direct&&!path()[1].direct);
const frozen=path();
graph.edges[0].cut=true;
assert.equal(ids(path()),'B,C');
assert.equal(ids(frozen),'A,B,C');
graph.nodes[0].parts[0].text='内容已改';
assert.equal(frozen[0].parts[0].text,'正文_A 细节');
graph.edges.push(link('A','C'));
assert.equal(ids(path()),'A,B,C');
graph.edges.push(link('C','A'));
assert(valid(graph));
assert.equal(ids(path()),'A,B,C');
graph.edges[0].cut=false;
assert.equal(ids(path()),'A,B,C');
assert.equal(ids(path(graph,[{id:'B',part:'p1'},{id:'B',part:'p1'}])),'B');
const narrow=path(graph,[{id:'B',part:'p1',text:'细节'}]);
assert(!prompt(narrow).includes('title_B')&&!prompt(narrow).includes('正文_B'));
assert.equal(narrow[0].parts[0].text,'细节');
assert.equal(ids(path(graph,[{id:'missing'},{id:'D',part:'missing'}])),'');
graph.edges=graph.edges.slice(0,3);
graph.edges[1].parts=['p2'];
assert.equal(ids(path()),'B,C');
assert(!prompt(path()).includes('正文_B'));
assert(!prompt(path()).includes('title_B'));
assert(prompt(path()).includes('SECOND_B'));
graph.edges[1].excerpt='已编辑前的原句';
assert(prompt(path()).includes('已编辑前的原句'));
assert(!prompt(path()).includes('SECOND_B'));
delete graph.edges[1].excerpt;delete graph.edges[1].parts;
const mixed=path(graph,[{id:'C'},{id:'B',part:'p1'}]);
assert.equal(ids(mixed),'B,C');
assert(!prompt(mixed).includes('SECOND_B'));
const stable=prompt(path());
graph.nodes[2].x=-199;graph.groups[0].folded=false;
assert.equal(stable,prompt(path()));
for(const modify of [
  g=>g.edges[0].to='missing',g=>g.edges[0].to='A',g=>g.edges[0].parts=['missing'],
  g=>g.nodes.push(g.nodes[0]),g=>g.groups[0].members=['ghost'],g=>g.groups[0].folded='yes',
  g=>g.nodes[0].x=Infinity,g=>g.nodes[1].rev=-1,g=>g.nodes[0].parts[0].id='bad:part',
  g=>g.edges[0].excerpt='x'.repeat(100001),g=>g.nodes[3].parts[1].text={},
  g=>g.nodes[3].parts[1].id='p1',g=>g.edges[0].cut=1,g=>g.groups=[null],g=>g.nodes[0]=null
]){
  const copy=structuredClone(graph);modify(copy);assert(!valid(copy),String(modify))
}
for(const bad of [null,[],{},1,'a',false])assert(!valid(bad));
const many={nodes:Array.from({length:2000},(_,i)=>make(String(i))),edges:[],groups:[]};
for(let i=1;i<many.nodes.length;i++)many.edges.push(link(String(i-1),String(i)));
many.edges.push(link('1999','0'));
assert(valid(many));
assert.equal(path(many,[{id:'1999'}]).length,2000);
const line=[{x:0,y:0},{x:10,y:10},{x:12,y:8}];
assert(intersect(0,10,10,0,line));
assert(intersect(5,5,5,5,line));
assert(intersect(11,0,11,12,line));
assert(intersect(10,10,18,18,line));
assert(intersect(-2,-2,3,3,line));
assert(!intersect(-2,-2,-1,-1,line));
assert(!intersect(2,3,5,6,line));
assert(!intersect(0,0,5,10,[]));
assert(!intersect(0,0,5,10,[null,{}]));
console.log('PASS graph isolation, snapshots, cycles, selected components, validation, 2000-node traversal, cut tests');
