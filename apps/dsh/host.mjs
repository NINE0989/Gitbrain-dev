import { updateHandler } from './updates.mjs'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { messagesFor } from '../../packages/providers/src/messages.mjs'
import { isWorkspace } from './project.mjs'
import { registerArchive } from './archive.mjs'

export const inject=['connection','llm','agentDefaultModel','storageDomain','workspaceRegistry']
const base='/api/gitbrain/'
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain'}
const failure='dsh 未返回完整回答。请检查默认模型与登录状态，再重试。'
const failureMessage=()=>process.env.GITBRAIN_TRIAL==='1'?'示例服务未返回结果。请使用试用包的默认配置，重新运行 start.cmd。':failure
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}})

export async function generate(ctx,request){
  if(request.headers.get('content-type')!=='application/json' ||
     request.headers.get('x-gitbrain')!=='panel') return json({error:'请从 GitBrain 面板重试。'},403)
  const workspace=request.headers.get('x-gitbrain-workspace')
  if(!isWorkspace(workspace) || !ctx.workspaceRegistry.get(workspace))
    return json({error:'找不到当前工作区，请回到 dsh 重新选择会话。'},403)
  const raw=await request.text()
  if(raw.length>1048576) return json({error:'上下文过长，请缩小范围。'},413)
  let input,messages
  try { input=JSON.parse(raw); messages=messagesFor(input) } catch {}
  if(input?.attachments?.length) return json({error:'宿主模型目前仅接收文字。'},400)
  if(!messages) return json({error:'请检查文稿、选区和问题。'},400)
  if(JSON.stringify(messages).length>36000) return json({error:'材料过长，请缩小范围。'},413)
  // Use the profile's model. Never forward credentials, raw chat history,
  // agent tools or private reasoning. There is no fallthrough to a Web key.
  const cancelled=new AbortController()
  const signal=AbortSignal.any([request.signal,cancelled.signal,AbortSignal.timeout(150000)])
  async function* tokens(){
    signal.throwIfAborted()
    const route=ctx.agentDefaultModel.currentSelection()
    // A signed-in custom provider must never be presented as the local example.
    if (process.env.GITBRAIN_TRIAL==='1' && (route.provider!=='deepseek-official' ||
        process.env.DEEPSEEK_BASE_URL!=='http://127.0.0.1:54881/v1')) {
      throw Error('Unexpected trial model')
    }
    const options={...route,signal,maxTokens:4096,system:messages[0].content,
      messages:messages.slice(1).map(({role,content})=>({
        role,content:[{type:'text',text:content}],...role==='assistant'?
          {id:crypto.randomUUID(),source:{kind:'model',provider:route.provider,model:route.model}}:{}
      }))}
    let hasText=false
    for await(const chunk of ctx.llm.stream(options)){
      signal.throwIfAborted()
      if(chunk.type==='text-delta'){
        if(chunk.text.trim()) hasText=true
        yield chunk.text
      }
      if(chunk.type==='finish'){
        if(chunk.reason.kind==='stop' && hasText) return
        break
      }
    }
    throw Error(failure)
  }
  if(input.action!=='start' && input.action!=='continue'){
    try {
      let answer=''
      for await(const delta of tokens()) answer+=delta
      return json({answer})
    }catch{return json({error:failureMessage()},502)}
  }
  const encoder=new TextEncoder()
  return new Response(new ReadableStream({
    cancel(){cancelled.abort()},
    async start(controller){
      const send=item=>controller.enqueue(encoder.encode(JSON.stringify(item)+'\n'))
      try{
        for await(const delta of tokens()) send({delta})
        send({done:true})
      }catch{if(!cancelled.signal.aborted)send({error:failureMessage()})}
      finally{if(!cancelled.signal.aborted)controller.close()}
    }
  }),{headers:{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-store'}})
}

export function apply(ctx){
  function route(file,method,fetch){
    ctx.connection.fetch.register({path:base+file,methods:[method],requestBody:'buffered',fetch})
  }
  // Only the build manifest contributes paths. Never resolve a client path on disk.
  for(const file of JSON.parse(readFileSync(new URL(/* @vite-ignore */ './assets.json',import.meta.url),'utf8'))){
    const url=new URL('./web/'+file,import.meta.url)
    const type=mime[extname(file)]
    if(type) route(file,'GET',async()=>new Response(await readFile(url),{headers:{
      'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
      'content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; frame-ancestors 'self'; base-uri 'none'; object-src 'none'",
      'cache-control':file.endsWith('.html')?'no-store':'private, max-age=86400'
    }}))
  }
  registerArchive(ctx,route)
  const meta=JSON.parse(readFileSync(new URL(/* @vite-ignore */ './package.json',import.meta.url),'utf8'))
  route('updates','GET',updateHandler(meta.version))
  route('assist','POST',req=>generate(ctx,req))
  route('model','GET',()=>{
    const {provider,model}=ctx.agentDefaultModel.currentSelection()
    return json({provider,model,trial:process.env.GITBRAIN_TRIAL==='1'})
  })
}
