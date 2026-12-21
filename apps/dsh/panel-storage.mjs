import * as idb from 'idb'
import {prefixFor,storageFor} from './project.mjs'

// The parent replaces the iframe on a project switch. Pin this instance to
// exactly one ID, including asynchronous saves that finish after a switch.
const workspace = window.frameElement?.dataset.workspace
const prefix = prefixFor(workspace)
export const localStorage = storageFor(workspace,window.localStorage)
export const sessionStorage = storageFor(workspace,window.sessionStorage)
export const openDB = (name,...args) => idb.openDB(prefix + name,...args)
export const deleteDB = (name,...args) => idb.deleteDB(prefix + name,...args)

export const projectEvents = new EventTarget()
window.addEventListener('storage',event => {
  if (event.key !== null && !event.key.startsWith(prefix)) return
  const {newValue,oldValue} = event
  projectEvents.dispatchEvent(new StorageEvent('storage',{
    key:event.key?.slice(prefix.length) ?? null,newValue,oldValue
  }))
})

export function projectFetch(url,init) {
  const headers = new Headers(init.headers)
  headers.set('x-gitbrain-workspace',workspace)
  return window.fetch(url,{...init,headers})
}
