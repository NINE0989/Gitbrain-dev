import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, type Query } from '../packages/runtime/src/relevance.ts'
import { generationSlot, readAnswer } from '../packages/runtime/src/generation.ts'

const query: Query = {
  title:'实验计划', question:'试用期到期如何处理？', focus:'此条件', directions:['首期只验证付费用户'],
  selection:{first:5,last:5,prefix:'如果满足',suffix:'则生效。'},
  passages:[
    {text:'到期规则',heading:2},{text:'试用期结束后三天关闭下载。'},
    {text:'背景配色取蓝色。'},{text:'账号',heading:2},{text:'资格审核'},
    {text:'如果满足此条件则生效。'},{text:'限本人使用。'}
  ]
}
test('context keeps selection boundaries, instructions and relevant remote passages',()=>{
  const items=arrange(query)
  const text=items.map(i=>i.text).join('\n')
  for (const term of ['账号','如果满足','则生效','三天','付费用户','本人使用']) assert.ok(text.includes(term),term)
  assert.doesNotMatch(text,/此条件|蓝色/)
  assert.ok(arrange(query,40).reduce((n,i)=>n+Array.from(i.text).length,0)<=40)
})
test('new generation invalidates stale replies even when stale cleanup runs later',()=>{
  const slot=generationSlot()
  const a=slot.begin(), b=slot.begin()
  a.finish()
  assert.equal(a.current(),false)
  assert.equal(a.signal.aborted,true)
  assert.equal(b.current(),true)
  slot.cancel()
  assert.equal(b.current(),false)
})
test('preserve UTF-8 across packet boundaries, fail closed on truncated stream',async()=>{
  const data=new TextEncoder().encode('{"delta":"中文"}\n{"delta":"123"}\n{"done":true}')
  const response=new Response(new ReadableStream({
    start(c){for (const byte of data) c.enqueue(Uint8Array.of(byte)); c.close()}
  }))
  let answer=''
  await readAnswer(response,s=>answer+=s)
  assert.equal(answer,'中文123')
  await assert.rejects(readAnswer(new Response('{"delta":"不完整"}\n'),()=>{}),/中断/)
})

test('a long remote paragraph is excerpted around the relevant term',()=>{
  const paragraphs=query.passages.slice()
  paragraphs[1]={text:'前言。'.repeat(500)+'试用期满后三天关闭下载。'}
  const items=arrange({...query,passages:paragraphs})
  assert.ok(items.some(i=>i.text.includes('三天关闭下载')))
})
test('provider stream forwards only public content and rejects a truncated answer',async()=>{
  const path='../apps/web/stream.mjs'
  const { publicTokens }=await import(path)
  const event=(choice:object)=>'data: '+JSON.stringify({choices:[choice]})+'\r\n\r\n'
  const text=event({delta:{reasoning_content:'不显示',content:'第一段'}})
  async function parse(raw:string) {
    let value=''
    for await (const chunk of publicTokens(new Response(raw).body)) value+=chunk
    return value
  }
  assert.equal(await parse(text+event({delta:{content:'第二段'},finish_reason:'stop'})),'第一段第二段')
  await assert.rejects(parse(text),/missing finish/)
  await assert.rejects(parse(text+event({finish_reason:'length'})),/incomplete/)
})
