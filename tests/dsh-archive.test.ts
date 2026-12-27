import {test} from 'node:test'
import assert from 'node:assert/strict'

const path = '../apps/dsh/archive.mjs'
const {registerArchive, validateSnapshot} = await import(path)
const child = crypto.randomUUID()
const manuscript = {title:'草稿',body:{type:'doc',content:[{type:'paragraph'}]}}
function example() {
  const version = {number:1,revision:'1',text:'原文',id:'demo'}
  return {format:1,root:'demo',nodes:[
    {card:{id:'demo',x:0,y:0},versions:[version],branches:[]},
    {card:{id:child,x:1,y:0,parent:'demo',branch:''},branches:[],
      versions:[{...version,id:'gitbrain-topic-'+child}],draft:{...manuscript,base:1,evidence:[]}}
  ],decisions:[]}
}
test('archive checks topology, history identity and sketchy editor content',()=>{
  const snapshot = example()
  validateSnapshot(snapshot)
  const node = snapshot.nodes[1]!
  for (const card of [{id:'../outside'},{parent:child},{id:'demo'},{x:Infinity},{quote:{}}]) {
    assert.throws(()=>validateSnapshot({...snapshot,nodes:[snapshot.nodes[0],{...node,card:{...node.card,...card}}]}))
  }
  for (const fields of [
    {versions:[]}, {versions:[{...node.versions[0],id:'elsewhere'}]}, {draft:{...node.draft,base:2}},
    {draft:{...node.draft,body:{type:'doc',content:[{type:'script'}]}}},
    {draft:{...node.draft,body:{type:'doc',content:[{type:'text',text:'危险',
      marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]}]}}}
  ]) assert.throws(()=>validateSnapshot({...snapshot,nodes:[snapshot.nodes[0],{...node,...fields}]}))
})

test('archive keeps TableKit cells but rejects unsafe attributes and project-local image references',()=>{
  const snapshot=example()
  const version=snapshot.nodes[0]!.versions[0]!
  function check(node:unknown){
    const root={...snapshot.nodes[0],versions:[{...version,content:{...manuscript,body:{type:'doc',content:[node]}}}]}
    return validateSnapshot({...snapshot,nodes:[root]})
  }
  const cell=(type:string,attrs:unknown)=>({type,attrs,content:[{type:'paragraph',content:[{type:'text',text:'正文'}]}]})
  const table=(attrs:unknown)=>({type:'table',content:[
    {type:'tableRow',content:[cell('tableHeader',{colspan:2,rowspan:1,colwidth:[130,160],align:'center'})]},
    {type:'tableRow',content:[cell('tableCell',attrs),cell('tableCell',{colspan:1,rowspan:1,colwidth:null,align:null})]}
  ]})
  check(table({colspan:1,rowspan:1,colwidth:[130],align:'right'}))
  for(const bad of [{colspan:0},{rowspan:-1},{colwidth:['1']},{align:'url()'},{style:'position:fixed'}]){
    assert.throws(()=>check(table(bad)))
  }
  for(const type of ['image','documentImage'])assert.throws(()=>check({type,attrs:{id:crypto.randomUUID()}}))
})

test('archive routes stay scoped, metadata omits content, save is append-only, and storage failures are recoverable',async()=>{
  let handler!:(request:Request)=>Promise<Response>
  let dispose!:()=>Promise<void>
  let opens = 0, closes = 0
  const a = crypto.randomUUID(), b = crypto.randomUUID()
  const records = new Map<string,unknown>()
  const ctx = {
    workspaceRegistry:{get:(id:string)=>id===a||id===b},
    storageDomain:{async open({name,tables}:{name:string;tables:{snapshots:{valueSchema:{parse:(v:unknown)=>unknown}}}}) {
      assert.equal(name,'gitbrain')
      if (!opens++) throw Error('private disk error')
      return {
        table:()=>({get:records.get.bind(records),delete:records.delete.bind(records),entries:records.entries.bind(records),
          put:(id:string,v:unknown)=>records.set(id,tables.snapshots.valueSchema.parse(v))}),
        close:()=>{closes++}
      }
    }},
    effect:(setup:()=>typeof dispose)=>{dispose=setup()}
  }
  await registerArchive(ctx,(file:string,method:string,fetch:typeof handler)=>{
    assert.equal(file,'archive')
    assert.equal(method,'POST')
    handler = fetch
  })
  const send = (data:unknown,panel='panel',project:string=a)=>handler(new Request('http://localhost/api/gitbrain/archive',{
    method:'POST',headers:{'x-gitbrain':panel,'x-gitbrain-workspace':project,'content-type':'application/json'},body:JSON.stringify(data)
  }))
  assert.equal((await send({action:'list'},'')).status,403)
  assert.equal((await send({action:'list'},'panel','')).status,403)
  assert.equal((await send({action:'list'},'panel',crypto.randomUUID())).status,403)
  assert.equal((await send({action:'restore',id:'../outside'})).status,400)
  assert.equal((await send({action:'save',snapshot:{}})).status,400)
  assert.equal((await send('x'.repeat(8*1024*1024))).status,413)
  assert.equal(opens,0)
  const failure = await send({action:'list'})
  assert.equal(failure.status,503)
  assert.doesNotMatch(await failure.text(),/private disk error/)
  const snapshot = example()
  const {id} = await (await send({action:'save',snapshot})).json()
  const next = await (await send({action:'save',snapshot,id})).json()
  assert.notEqual(id,next.id)
  const list = await (await send({action:'list'})).json()
  assert.equal(list.length,2)
  assert.doesNotMatch(JSON.stringify(list),/原文|草稿/)
  assert.deepEqual(await (await send({action:'list'},'panel',b)).json(),[])
  for(const action of ['restore','delete']) assert.equal((await send({action,id},'panel',b)).status,404)
  assert.deepEqual(await (await send({action:'restore',id})).json(),snapshot)
  await send({action:'delete',id})
  assert.equal((await send({action:'restore',id})).status,404)
  assert.equal(records.size,1)
  const legacy=crypto.randomUUID()
  records.set(legacy,{id:legacy,snapshot,created:0})
  assert.equal((await send({action:'restore',id:legacy})).status,404)
  assert.equal((await (await send({action:'list'})).json()).length,1)
  assert.ok(records.has(legacy))
  await dispose()
  assert.equal(closes,1)
})

test('archive accepts known highlight styles and only links inside the current canvas',()=>{
  const snapshot=example()
  const from={topic:'demo',node:'demo',quote:'原文',before:'',after:''}
  const to={...from,node:child}
  const link={id:crypto.randomUUID(),from,to,via:'手动'}
  validateSnapshot({...snapshot,points:[link]})
  for(const end of [{...to,node:crypto.randomUUID()},{...to,topic:crypto.randomUUID()},{...to,quote:'a'.repeat(501)}])
    assert.throws(()=>validateSnapshot({...snapshot,points:[{...link,to:end}]}))
  assert.throws(()=>validateSnapshot({...snapshot,points:[link,link]}))
  const withMark=(mark:unknown)=>({...snapshot,nodes:[{...snapshot.nodes[0],branches:[
    {id:crypto.randomUUID(),text:'原文',from:1,to:3,before:'',after:'',updated:1,turns:[{question:'问',answer:'答'}],mark}
  ]}]})
  validateSnapshot(withMark({style:'underline',tone:'rose'}))
  assert.throws(()=>validateSnapshot(withMark({style:'fill',tone:'red'})))
  assert.throws(()=>validateSnapshot(withMark({style:'custom',tone:'mint'})))
})
