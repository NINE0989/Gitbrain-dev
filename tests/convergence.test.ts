import {test} from 'node:test'
import assert from 'node:assert/strict'
import {integrate,planFor,collect,convergenceInput,revise,decisionContext,reviewCandidates,type RecordEntry,type Plan} from '@gitbrain/runtime'

const branch={id:'x',text:'试用期',from:1,to:4,before:'',after:'',updated:0,
  turns:[{question:'限制？',answer:'七天'},{question:'备选？',answer:'三天'}]}
const nodes=[{id:'a',title:'产品',revision:1,markdown:'原文和其他内容',locked:false,
  branches:[branch,{...branch,id:'y',merged:true},{...branch,id:'z',detached:true}]},
  {id:'b',title:'其他',revision:2,markdown:'其他节点',locked:false,branches:[]}]
const base:Plan={goal:'knowledge',range:'local',ids:['a','b'],current:'a',anchor:{...branch,branch:'x',turn:0},includeThreads:true}
test('nine scope/goal combinations isolate selections, open branches and explicitly chosen nodes',()=>{
  for(const range of ['local','node','global'] as const) for(const goal of ['knowledge','draft','decision'] as const) {
    const plan={...base,range,goal}
    const refs=collect(nodes,plan)
    const input=convergenceInput(plan,refs,'')
    assert.equal(input.goal,goal)
    assert.equal(refs.length,range==='global'?3:2)
    assert.equal(refs[1]?.text.includes('三天'),range!=='local')
    assert.equal(refs[0]?.text,range==='local'?'试用期':'原文和其他内容')
    assert.ok(!JSON.stringify(input.context).includes('revision'))
  }
  assert.throws(()=>collect(nodes,{...base,range:'global',ids:[]}))
  assert.throws(()=>collect(nodes,{...base,current:'deleted'}))
  assert.throws(()=>convergenceInput(base,[{node:'a',revision:1,label:'x',text:'长'.repeat(28001)}],''))
})
test('only active decisions enter matching scopes, replacements keep history and stale writes fail',()=>{
  const item:RecordEntry={id:'d',documentId:'t',node:'a',quote:'试用期',revision:1,scope:'local',status:'active',
    value:'允许试用七天',reason:'验证',timestamp:1,sources:[]}
  const log=revise([],item)
  assert.equal(decisionContext(log,['a'],'').length,0)
  assert.equal(decisionContext(log,['b'],'试用期').length,0)
  assert.equal(decisionContext(log,['a'],'关于试用期').length,1)
  const next=revise(log,{...item,scope:'global',revision:2,value:'关闭试用'})
  assert.equal(reviewCandidates('恢复试用',next).length,1)
  assert.equal(decisionContext(next,['b'],'').length,1)
  assert.throws(()=>revise(next,item))
  assert.equal(decisionContext(revise(next,{...next[1]!,revision:3,status:'withdrawn'}),['a'],'试用期').length,0)
  assert.equal(next[0]?.value,item.value)
})

test('gateway accepts only known convergence goals and keeps materials in the user message',async()=>{
  const path='../apps/web/messages.mjs'
  const {messagesFor}=await import(path)
  const input=convergenceInput(base,collect(nodes,base),'按条件解释')
  const messages=messagesFor(input)
  assert.match(messages[0].content,/反例/)
  assert.doesNotMatch(messages[0].content,/试用期/)
  assert.match(messages[1].content,/试用期/)
  assert.equal(messagesFor({...input,goal:'unknown'}),null)
})

test('absorb follows live descendants, merge stays one level up, selection is exact',()=>{
  const graph=[{id:'a'}, {id:'c',parent:'b'}, {id:'b',parent:'a',branch:'x'},
    {id:'d',parent:'a'}, {id:'e',parent:'a',deleted:true}, {id:'f',parent:'e'}]
  const all=planFor(graph,{kind:'absorb',id:'a'})
  assert.deepEqual(all.ids,['a','b','d','c'])
  assert.equal(all.current,'a')
  assert.equal(all.range,'node')
  assert.deepEqual(planFor(graph,{kind:'absorb',id:'b'}).ids,['b','c'])
  assert.deepEqual(planFor(graph,{kind:'merge',id:'b'}).ids,['a','b'])
  assert.deepEqual(planFor(graph,{kind:'merge',id:'c'}).ids,['b','c'])
  assert.throws(()=>planFor(graph,{kind:'merge',id:'f'}))
  assert.throws(()=>planFor(graph,{kind:'absorb',id:'d'}))
  assert.throws(()=>planFor(graph,{kind:'selection',ids:['e']}))
  const selected=planFor(graph,{kind:'selection',ids:['a','d','d']})
  assert.equal(selected.range,'global')
  assert.deepEqual(selected.ids,['a','d'])
  assert.equal(collect(nodes,planFor(graph,{kind:'selection',ids:['a']})).length,1)
})

test('automatic convergence mixes purposes in one call and separates the target from supporting material',async()=>{
  const path='../apps/web/messages.mjs'
  const {messagesFor}=await import(path)
  const graph=[{id:'a'},{id:'b',parent:'a',branch:'x'}]
  const plan=planFor(graph,{kind:'merge',id:'b'})
  const refs=collect([nodes[0]!,{...nodes[1]!,parent:'a',origin:'x'}],plan)
  assert.equal(refs.length,2)
  assert.match(refs[0]!.label,/目标原文/)
  assert.match(refs[1]!.label,/试用期/)
  const input=convergenceInput(plan,refs,'保留推导和取舍',[{text:'原文和其他内容',replace:false}])
  const messages=messagesFor(input)
  assert.equal(input.goal,'auto')
  assert.match(messages[0].content,/融合知识笔记、文稿和决策/)
  assert.match(messages[0].content,/@@ after N/)
  assert.match(messages[1].content,/【1】/)
  assert.doesNotMatch(messages[0].content,/替换该节点的完整正文/)
  assert.doesNotMatch(messages[0].content,/保留推导|试用期/)
  assert.match(messages[1].content,/保留推导和取舍/)
  const local=planFor(graph,{kind:'local',id:'a',anchor:base.anchor!})
  const request=convergenceInput(local,collect(nodes,local),'')
  assert.equal(request.context.length,2)
  assert.match(messagesFor(request)[0].content,/原位替换/)
  assert.doesNotMatch(JSON.stringify(request.context),/三天/)
})

test('integration addresses the original blocks once and cannot drop unmentioned material',()=>{
  const blocks=[{text:'不可改',replace:false},{text:'试用期',replace:true},{text:'不可改',replace:false}]
  assert.deepEqual(integrate(blocks,'@@ after 2\n$N$ 天\n@@ replace 2\n## 使用期\n@@ after 1\n新增'),[
    {original:0},{markdown:'新增'},{markdown:'## 使用期',replacement:1},{markdown:'$N$ 天'},{original:2}
  ])
  for(const answer of ['整篇重写','@@ delete 1\n忽略','@@ after 0\n错','@@ after 4\n错','@@ replace 2\n ',
    '@@ replace 1\n篡改','@@ after 1\n好\n@@ replace 3\n错','@@ replace 2\n一\n@@ replace 2\n二'])
    assert.throws(()=>integrate(blocks,answer),/安全定位/)
})
