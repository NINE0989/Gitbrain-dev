import {selection} from '@gitbrain/bridge'
import type {Capture} from '@gitbrain/core/v1'
import {requestAssist, type AssistInput, type TopicRequest} from '@gitbrain/runtime'
import './dsh.css'

export const inDsh=typeof document!=='undefined' && document.documentElement.dataset.dsh==='true'
export function backToChat(){
  if(inDsh) window.parent.postMessage('gitbrain:back',location.origin)
}
export function requestInWorkspace(input:AssistInput|TopicRequest,signal:AbortSignal){
  if(!inDsh)return requestAssist(input,signal)
  return fetch('./assist',{method:'POST',headers:{'content-type':'application/json','x-gitbrain':'panel'},
    body:JSON.stringify(input),signal})
}
// The parent holds one explicit selection until the appropriate Board is ready.
// No excerpt content, session address or model credential travels in a URL.
export function connectPanel(topic:string,receive:(value:Capture,answer:boolean)=>void){
  if(!inDsh || window.parent===window) return
  try{ sessionStorage.setItem('gitbrain:dsh:panel',topic) }catch{}
  function message(event:MessageEvent){
    if(event.source!==window.parent || event.origin!==location.origin || event.data?.type!=='gitbrain:excerpt') return
    try{receive(selection(event.data.capture),event.data.answer===true)}catch{return}
  }
  window.addEventListener('message',message)
  window.parent.postMessage('gitbrain:ready',location.origin)
  return ()=>window.removeEventListener('message',message)
}

type Camera={x:number;y:number;zoom:number}
export function rememberView(topic:string,id:string,camera:Camera){
  if(!inDsh) return
  try{
    sessionStorage.setItem('gitbrain:view:'+topic,JSON.stringify({id,camera,width:innerWidth,height:innerHeight}))
  }catch{}
}
export function previousView(topic:string,ids:string[]){
  if(!inDsh)return
  try{
    const view=JSON.parse(sessionStorage.getItem('gitbrain:view:'+topic)||'null')
    if(!view || !ids.includes(view.id))return
    const {x,y,zoom}=view.camera
    const sameSize=view.width===innerWidth && view.height===innerHeight
    if([x,y,zoom].every(Number.isFinite) && zoom>0 && zoom<=5)
      return {id:String(view.id),camera:sameSize?{x,y,zoom}:undefined}
  }catch{}
}
