/// <reference types="vite/client" />
import * as ort from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { encoder } from './bge.ts'

async function load() {
  const asset = async (name:string) => {
    const response = await fetch('/models/bge-zh-75c43b0/' + name, { mode: 'same-origin' })
    if (!response.ok || response.headers.get('content-type')?.includes('html')) throw Error('missing')
    return response
  }
  const vocab = await (await asset('tokenizer.json')).json()
  const config = await (await asset('tokenizer_config.json')).json()
  const weights = await (await asset('model_int8.onnx')).arrayBuffer()
  ort.env.wasm.wasmPaths = {wasm: new URL(wasm, self.location.href).href}
  return encoder(new Uint8Array(weights), vocab, config)
}

let ready: ReturnType<typeof load> | undefined
let queue = Promise.resolve()
self.onmessage = ({data:{id,text,query}}) => {
  queue = queue.then(async () => {
    const encode = await (ready ??= load())
    self.postMessage({ id, vector: await encode(text, query) })
  }).catch(() => self.postMessage({id, failed:true}))
}
