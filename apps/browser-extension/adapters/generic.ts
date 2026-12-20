import type {CapturePort} from '@gitbrain/core/v1'
import {selection} from '@gitbrain/bridge'

// The page function runs in an isolated world. Do not depend on a site's chat DOM,
// fetch conversations, inspect text inputs or send anything back to the host.
export function selectedPageText() {
  const element=document.activeElement
  if (element?.matches('input,textarea,[contenteditable=true]')) return null
  const text=window.getSelection()?.toString().trim()
  return text?{version:1,text,title:document.title.slice(0,300),url:location.origin+location.pathname}:null
}

export function pageAdapter(execute:()=>Promise<unknown>):CapturePort {
  return {async capture(){
    const raw=await execute()
    return raw?selection(raw):null
  }}
}
