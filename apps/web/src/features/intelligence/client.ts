import {createContext, useContext, useEffect, useSyncExternalStore} from 'react'
import type {Editor} from '@tiptap/react'
import {ledger,ledgerVersion} from '../convergence/ledger.ts'
import {NodeId} from '../convergence/surfaces.ts'
import {decisionContext,harness, type AssistInput} from '@gitbrain/runtime'
import {cached, clearVectors, localBge} from '@gitbrain/local-inference'
import {enabled, preferenceEvent} from './preferences.ts'
import {requestInWorkspace} from '../../adapters/dsh.ts'
import {currentQuery} from '../document/context.ts'
import type {Scope} from '../document/Manuscript.tsx'

export const TopicContext=createContext('')
type State='idle'|'loading'|'ready'|'missing'|'off'
let state:State=enabled('semantic')?'idle':'off'
const watchers=new Set<()=>void>()
function update(next:State) {
  if (next===state) return
  state=next
  for (const notify of watchers) notify()
}
export function useModelState() {
  return useSyncExternalStore(cb=>{watchers.add(cb);return ()=>{watchers.delete(cb)}},()=>state)
}
let worker=localBge(update)
const fallback=harness()
let active:{id:string;runtime:ReturnType<typeof harness>}|undefined
function reset(){
  active=undefined
  worker.close()
  worker=localBge(update)
  update(enabled('semantic')?'idle':'off')
}
window.addEventListener(preferenceEvent,reset)
window.addEventListener('storage',e=>{if (!e.key || e.key==='gitbrain:semantic') reset()})
export async function clearIndex() {
  reset()
  await clearVectors()
}
export function runtime(id:string) {
  if (state==='missing'||!enabled('semantic')) return fallback
  if (active?.id!==id) active={id,runtime:harness(cached(worker.model,id))}
  return active.runtime
}
export function topicEncoder() {
  if (state!=='missing' && enabled('semantic')) return cached(worker.model,'topic-index')
}

export function useAssist() {
  const id=useContext(TopicContext)
  const node=useContext(NodeId)
  return async (input:AssistInput,signal:AbortSignal)=>{
    const withMemory=input.action!=='converge' && input.action!=='start'
    const read=()=>withMemory?decisionContext(ledger(id),[node],input.query?.focus ?? ''):[]
    let baseline=withMemory?ledgerVersion(id):''
    const decisions=read()
    const ensureCurrent=()=>{
      signal.throwIfAborted()
      if (!withMemory || ledgerVersion(id)===baseline) return
      const latest=ledgerVersion(id)
      if (JSON.stringify(read())!==JSON.stringify(decisions))
        throw Error('相关决策已更新，已停止使用旧回答。请重新发送。')
      baseline=latest
    }
    if (withMemory) {
      input={...input,context:[...input.context,...decisions]}
    }
    const prepared=await runtime(id).prepare(input,signal,enabled('web'))
    ensureCurrent()
    if (!enabled('web')) prepared.webMode='off'
    const response=await requestInWorkspace(prepared,signal)
    try {ensureCurrent()} catch(err) {
      await response.body?.cancel().catch(()=>{})
      throw err
    }
    return {response,ensureCurrent}
  }
}

export function useLocalContext(editor:Editor, text:string, body?:object, scope?:Scope) {
  const id=useContext(TopicContext)
  const status=useModelState()
  const enabledHere=status!=='off' && status!=='missing'
  useEffect(()=>{
    if (!enabledHere || (!body && !text.trim())) return
    const task=new AbortController()
    const timer=setTimeout(()=>{
      if (editor.isDestroyed || editor.view.composing || editor.isEmpty) return
      const query=currentQuery(editor.state.doc,'',[],scope)
      const local=runtime(id)
      const work=text.trim()?local.rank(query,text,task.signal):local.warm(query,task.signal)
      void work.catch(()=>{/* Optional local enhancement. */})
    },text.trim()?320:950)
    return ()=>{clearTimeout(timer);task.abort()}
  },[id,enabledHere,editor,text,body,scope])
}
