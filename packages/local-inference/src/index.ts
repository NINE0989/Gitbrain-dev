import { openDB } from 'idb'
import type { EmbeddingPort, Vector } from '@gitbrain/core/v1'

const cacheName = 'gitbrain-local-vectors-v1'
const connect = () => openDB(cacheName,1,{upgrade(db){db.createObjectStore('vectors')}})
export async function clearVectors() {
  const db = await connect()
  try { await db.clear('vectors') } finally { db.close() }
}

// Persistent cache stores only document vectors and hashes. Query vectors live in memory.
export function cached(model:EmbeddingPort, workspace:string):EmbeddingPort {
  const memory = new Map<string, Vector>()
  const pending = new Map<string,Promise<Vector>>()
  const keyFor = async (text:string, purpose:string) => {
    const bytes = new TextEncoder().encode(JSON.stringify([workspace,model.modelId,model.dimensions,purpose,text]))
    const hash = await crypto.subtle.digest('SHA-256',bytes)
    return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('')
  }
  async function compute(key:string, text:string, purpose:'query'|'document') {
    const db = purpose === 'document' ? await connect().catch(()=>null) : null
    try {
      let vector: Vector | undefined = await db?.get('vectors',key).catch(()=>null)
      if (vector?.length !== model.dimensions || !vector.every(Number.isFinite)) {
        vector = (await model.embed([text],{purpose}))[0]
        if (vector?.length !== model.dimensions || !vector.every(Number.isFinite)) throw Error('无效的向量')
        // Bounded, disposable index. Quota and privacy modes must not break writing.
        if (db) try {
          const tx = db.transaction('vectors','readwrite')
          if (await tx.store.count() >= 4096) {
            const keys = await tx.store.getAllKeys(undefined,256)
            for (const old of keys) await tx.store.delete(old)
          }
          const done = tx.done.catch(()=>{})
          await tx.store.put(vector,key)
          await done
        } catch { /* memory cache still works */ }
      }
      return vector
    } finally { db?.close() }
  }
  return {
    modelId:model.modelId, dimensions:model.dimensions,
    async embed(texts,{purpose,signal}) {
      const results = []
      for (const text of texts) {
        signal?.throwIfAborted()
        const key = await keyFor(text,purpose)
        let vector = memory.get(key)
        if (!vector) {
          if (!pending.has(key)) pending.set(key,compute(key,text,purpose).finally(()=>pending.delete(key)))
          vector = await pending.get(key)!
          if (memory.size >= 1024) memory.delete(memory.keys().next().value!)
          memory.set(key,vector)
        }
        signal?.throwIfAborted()
        results.push(vector)
      }
      return results
    }
  }
}

export function localBge(onState:(state:'loading'|'ready'|'missing')=>void) {
  let worker:Worker | undefined
  let nextId = 0, disabled = false
  const pending = new Map<number,{resolve:(v:Vector)=>void; reject:(e:Error)=>void}>()
  function close() {
    disabled = true
    worker?.terminate()
    worker=undefined
    for (const job of pending.values()) job.reject(Error('本地推理不可用'))
    pending.clear()
  }
  function fail() {close(); onState('missing')}
  function run(text:string,query:boolean) {
    if (disabled) throw Error('未启用本地推理')
    if (!worker) {
      onState('loading')
      worker = new Worker(new URL('./worker.ts', import.meta.url), {type:'module'})
      worker.onerror = fail
      worker.onmessage = ({data:{id,vector,failed}}) => {
        if (failed) return fail()
        onState('ready')
        pending.get(id)?.resolve(vector)
        pending.delete(id)
      }
    }
    return new Promise<Vector>((resolve,reject)=>{
      const id = ++nextId
      const timeout = setTimeout(fail, 30000)
      pending.set(id,{
        resolve(v){clearTimeout(timeout); resolve(v)},
        reject(e){clearTimeout(timeout); reject(e)}
      })
      worker!.postMessage({id,text,query})
    })
  }
  const model:EmbeddingPort = {
    modelId:'Xenova/bge-small-zh-v1.5@75c43b0-int8-cls-v1', dimensions:512,
    async embed(texts,{purpose,signal}) {
      const vectors=[]
      for (const text of texts) {
        signal?.throwIfAborted()
        vectors.push(await run(text,purpose==='query'))
        signal?.throwIfAborted()
      }
      return vectors
    }
  }
  return {model,close}
}
