import {selection} from '@gitbrain/bridge'
import type {CapturePort} from '@gitbrain/core/v1'

// dsh supplies a user-authorised selection, never a conversation history.
export function dshCapture(read:()=>Promise<{text:string;title:string}|null>):CapturePort {
  return {async capture(){
    const value=await read()
    return value?selection({version:1,title:value.title,text:value.text}):null
  }}
}
