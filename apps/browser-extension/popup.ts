import {pack} from '@gitbrain/bridge'
import {pageAdapter,selectedPageText} from './adapters/generic.ts'

declare const chrome:{
  tabs:{query(options:{active:true;currentWindow:true}):Promise<{id?:number}[]>}
  scripting:{executeScript(options:{target:{tabId:number};func:typeof selectedPageText}):Promise<{result:unknown}[]>}
}
const statusLine=document.querySelector('p')!
const button=document.querySelector('button')!
const preview=document.querySelector('pre')!
const source=document.querySelector('small')!
const adapter=pageAdapter(async()=>{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  if (!tab?.id) return null
  const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:selectedPageText})
  return result?.result
})
adapter.capture().then(capture=>{
  if (!capture) {statusLine.textContent='请先在网页正文中划选文字。';return}
  source.textContent=capture.title+' · '+new URL(capture.url!).hostname
  preview.hidden=false
  preview.textContent=capture.text
  statusLine.textContent='将复制选文、网页标题和来源地址。'
  button.disabled=false
  button.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(pack(capture))
      statusLine.textContent='已复制。切换到 GitBrain 首页或画布，粘贴后确认导入。'
    } catch {statusLine.textContent='复制失败，请检查剪贴板权限。'}
  }
}).catch(()=>{statusLine.textContent='请在普通网页中选取不超过 32000 字的正文。'})
