import { randomUUID } from 'node:crypto'
import { providerRequest, statusError } from './transport.mjs'

// Only trusted server configuration may specify arbitrary endpoints. A browser
// can never redirect the default key or reuse a session key at a different host.
const providers = [
  { id:'deepseek', name:'DeepSeek', base:'https://api.deepseek.com', example:'deepseek-flash' },
  { id:'qwen', name:'通义千问（北京）', base:'https://dashscope.aliyuncs.com/compatible-mode/v1', example:'qwen-plus' },
  { id:'openai', name:'OpenAI', base:'https://api.openai.com/v1', example:'gpt-4o-mini' }
]
const lifetime = 12 * 60 * 60 * 1000
export function modelSessions(request=providerRequest) {
  const sessions = new Map()
  function session(req) {
    const name = 'gb_model_' + req.socket.localPort
    const token = req.headers.cookie?.split(/;\s*/).find(s=>s.startsWith(name+'='))?.slice(name.length+1)
    const current = sessions.get(token)
    return { name, token, current }
  }
  function active(req,defaults) {
    const { token,current } = session(req)
    if (!token) return defaults
    if (!current) return null
    return { ...current, proxy:defaults.proxy }
  }
  async function configure(req,res,send,defaults,signal) {
    const { name,token,current } = session(req)
    const summary = config => ({
      providers, provider:config?.provider || '', model:config?.model || '',
      host:config ? new URL(config.endpoint).host : '', ready:Boolean(config?.key && config?.model),
      expired:!config
    })
    if (req.method==='GET') return send(200,summary(active(req,defaults)))
    let body=''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body+=chunk
      if (body.length>8192) return send(413,{error:'配置内容过长。'})
    }
    let input
    try { input=JSON.parse(body) } catch { return send(400,{error:'无法读取配置。'}) }
    const cookie=name+'='
    const flags='; HttpOnly; SameSite=Strict; Path=/api'
    if (input?.action==='reset') {
      sessions.delete(token)
      res.setHeader('Set-Cookie',cookie+flags+'; Max-Age=0')
      return send(200,summary(defaults))
    }
    const provider=providers.find(p=>p.id===input?.provider)
    if (input?.action!=='apply' || !provider || typeof input.model!=='string' ||
        !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/.test(input.model) || typeof input.key!=='string')
      return send(400,{error:'请选择支持的服务并填写有效的模型 ID。'})
    const key=input.key || (current?.provider===provider.id && current.key)
    if (!key || !/^[!-~]{1,4096}$/.test(key)) return send(400,{error:'请填写该服务的 API 密钥。'})
    const config={provider:provider.id,endpoint:provider.base+'/chat/completions',model:input.model,key}
    const response=await request(config.endpoint,{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
      body:JSON.stringify({model:config.model,stream:false,max_tokens:64,messages:[{role:'user',content:'Reply only OK.'}]})
    },defaults.proxy)
    if (!response.ok) {
      await response.body?.cancel().catch(()=>{})
      return send(502,{error:statusError(response.status)})
    }
    const choice=(await response.json()).choices?.[0]
    if (typeof choice?.message?.content!=='string' || !choice.message.content.trim())
      return send(502,{error:'未收到可用文本，请检查模型是否支持对话。'})
    if (signal.aborted) return
    if (current && sessions.get(token)!==current) return send(409,{error:'配置已变化，请重新打开设置。'})
    const id=randomUUID()
    sessions.delete(token)
    sessions.set(id,config)
    setTimeout(()=>sessions.delete(id),lifetime).unref()
    res.setHeader('Set-Cookie',cookie+id+flags)
    return send(200,summary(config))
  }
  return { active, configure }
}
