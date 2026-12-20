import { test } from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { existsSync, readFileSync } from 'node:fs'
import { cached, clearVectors } from '@gitbrain/local-inference'

test('embedding cache separates models, workspaces and queries, shares work and observes cancellation', async () => {
  let calls=0
  const model={modelId:'a', dimensions:1, async embed(){return [Float32Array.of(++calls)]}}
  const index=cached(model,'A')
  const options={purpose:'document' as const}
  await Promise.all([index.embed(['文'],options),index.embed(['文'],options)])
  await cached(model,'A').embed(['文'],options)
  assert.equal(calls,1)
  await cached(model,'B').embed(['文'],options)
  await cached({...model,modelId:'b'},'A').embed(['文'],options)
  await index.embed(['文'],{purpose:'query'})
  await cached(model,'A').embed(['文'],{purpose:'query'})
  assert.equal(calls,5)
  await assert.rejects(index.embed(['文'],{...options,signal:AbortSignal.abort()}))
  await clearVectors()
  await cached(model,'A').embed(['文'],options)
  assert.equal(calls,6)
})

const dir = 'apps/web/public/models/bge-zh-75c43b0/'
test('BGE INT8 retrieves paraphrased Chinese sentences on real WASM', {skip:!existsSync(dir+'model_int8.onnx')},async()=>{
  const {env} = await import('onnxruntime-web/wasm')
  env.wasm.wasmBinary = readFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm')
  const {encoder} = await import('../packages/local-inference/src/bge.ts')
  const json = (file:string)=>JSON.parse(readFileSync(dir+file,'utf8'))
  const encode=await encoder(readFileSync(dir+'model_int8.onnx'),json('tokenizer.json'),json('tokenizer_config.json'))
  const q=await encode('如何减轻路面拥堵？',true)
  const score=(v:Float32Array)=>v.reduce((s,x,i)=>s+x*q[i]!,0)
  assert.ok(Math.abs(score(q)-1)<1e-5)
  assert.ok(score(await encode('发展公共交通可以缓解堵车问题。',false)) >
    score(await encode('苹果可以用来制作果酱。',false)))
})
