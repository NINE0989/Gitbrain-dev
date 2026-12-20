import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hybrid,chunks,harness,webPolicy,arrange} from '@gitbrain/runtime'
import type {EmbeddingPort} from '@gitbrain/core/v1'

const model:EmbeddingPort={modelId:'test',dimensions:2,async embed(texts) {
  return texts.map(x=>/公交|堵车/.test(x)?Float32Array.of(1,0):Float32Array.of(0,1))
}}
const docs=['开通公交线路','买苹果','吃香蕉','保持低温','读书'].map((text,i)=>({text,id:String(i),label:'',node:'current'}))

test('hybrid ranking uses live documents and falls back to exact terms',async()=>{
  const search=hybrid(model)
  assert.equal((await search.retrieve('堵车',docs))[0]?.text,'开通公交线路')
  assert.deepEqual(await search.retrieve('堵车',docs.slice(1)),[])
  const broken=hybrid({...model,async embed(){throw Error()}})
  assert.equal((await broken.retrieve('苹果',docs))[0]?.via,'keyword')
  const parts=chunks('😃'.repeat(800))
  assert.equal(parts.length,3)
  assert.ok(parts.every(x=>/^😃+$/u.test(x)))
})

test('foreground calls keep nearby text and abandon slow semantic ranking',async()=>{
  const query={title:'交通',directions:[],passages:docs,focus:''}
  const input={query,action:'continue' as const,context:[],turns:[],instruction:'堵车'}
  const controller=new AbortController()
  const ready=await harness(model).prepare(input,controller.signal)
  assert.ok(arrange({...ready.query!,question:'堵车'}).some(x=>x.text.includes('公交')))
  const slow=harness({...model,embed:()=>new Promise(()=>{})},10)
  const fallback=await slow.prepare(input,controller.signal)
  assert.equal(fallback.query,query)
  controller.abort()
  await assert.rejects(slow.prepare(input,controller.signal))
  assert.equal(webPolicy('不要联网，深度调研',true),'off')
  assert.equal(webPolicy('深度研究',true),'deep')
  assert.equal(webPolicy('访问网页',false),'off')
})
