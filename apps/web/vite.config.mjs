import { modelSessions } from './model-session.mjs'
import { attachFiles, transcribe } from '../../packages/providers/src/media.mjs'
import { messagesFor, completion, sourceNotes, providerRequest, requestError, statusError, publicTokens } from '../../packages/providers/src/index.mjs'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'


// Local prototype only. Never expose the provider key to the client bundle.
function credentials() {
  let file = {}
  try { file = parseEnv(readFileSync(new URL('../../.env.local', import.meta.url), 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  // Never send a default provider's key to an overridden endpoint.
  const proxy = process.env.AI_PROXY || file.AI_PROXY
  const endpoint = process.env.AI_BASE_URL || file.AI_BASE_URL
  if (endpoint) {
    const url = new URL(endpoint.replace(/\/+$/, '') + '/chat/completions')
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error()
    return { proxy, endpoint: url, key: process.env.AI_API_KEY || file.AI_API_KEY,
      model: process.env.AI_MODEL || file.AI_MODEL }
  }
  return { proxy, endpoint: 'https://api.deepseek.com/chat/completions', key: process.env.DEEPSEEK_API_KEY || file.DEEPSEEK_API_KEY,
    model: process.env.DEEPSEEK_MODEL || file.DEEPSEEK_MODEL || 'deepseek-flash' }
}

function install(server) {
  const models=modelSessions()
  server.middlewares.use(async (req, res, next) => {
    const settings=req.url==='/api/model'
    const speech=req.url==='/api/transcribe'
    if (!settings && !speech && req.url!=='/api/assist') return next()
    const send = (status, result) => {
      if (res.destroyed || res.writableEnded) return
      if (res.headersSent) return res.end(JSON.stringify({ error: '回答中断，已保留生成的文字。' }) + '\n')
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(result))
    }
    const host = req.headers.host || ''
    if (!/^127\.0\.0\.1:\d+$|^localhost:\d+$/.test(host) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)) return send(403, {})
    const abort = new AbortController()
    res.on('close', () => abort.abort())
    try {
      if (req.method !== 'GET' && (req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
          req.headers['content-type'] !== (speech?'audio/wav':'application/json'))) return send(403, {})
      const defaults=credentials()
      if (settings) return await models.configure(req,res,send,defaults,abort.signal)
      const config=models.active(req,defaults)
      if (!config) return send(409,{error:'临时模型已失效，请在设置中重新配置或恢复本机默认。'})
      const { proxy, endpoint, key, model } = config
      if (req.method === 'GET') return send(200, { ready: Boolean(key && model) })
      if (!key || !model) return send(503, { error: '请先配置模型服务。' })
      if (speech) {
        const chunks=[]
        let size=0
        for await (const chunk of req) {
          size+=chunk.length
          if (size>3840044) return send(413,{error:'单次录音最长 120 秒。'})
          chunks.push(chunk)
        }
        const [status,result]=await transcribe(config,Buffer.concat(chunks),abort.signal)
        return send(status,result)
      }
      let body = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        body += part
        if (body.length > 12 * 1024 * 1024) return send(413, { error: '请求过大，请减少附件或缩小范围。' })
      }
      let input
      try { input = JSON.parse(body) } catch { return send(400, {error:'无法读取请求，请刷新页面后重试。'}) }
      if (!input) return send(400, {error:'请求内容为空。'})
      const {attachments,...context}=input
      if (JSON.stringify(context).length>1024*1024) return send(413,{error:'上下文过长，请缩小范围。'})
      const stream = input.action === 'start' || input.action === 'continue'
      const messages = messagesFor(input)
      if (!messages) return send(400, { error: '请重新检查选区、上下文和问题。' })
      if (JSON.stringify(messages).length > 36000) return send(413, { error: '选文或问答过长，请缩小范围后重试。' })
      const payload=completion(config,stream,messages,input)
      const problem=attachFiles(config,payload,attachments)
      if (problem) return send(400,{error:problem})
      const response = await providerRequest(endpoint, {
        method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(payload.tools?180000:90000)]),
        body: JSON.stringify(payload)
      }, proxy)
      if (!response.ok) {
        await response.body?.cancel().catch(()=>{})
        if (response.status===400 && attachments?.some(file=>file.kind==='image'))
          return send(502,{error:'模型未接受图文请求，请检查图片或切换到支持图片的模型。'})
        return send(502, { error: statusError(response.status) })
      }
      if (stream) {
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control':'no-store, no-transform' })
        res.flushHeaders()
        const progress=phase=>{if(!res.destroyed) res.write(JSON.stringify({phase})+'\n')}
        for await (const delta of publicTokens(response.body,progress)) {
          if (res.destroyed) return
          res.write(JSON.stringify({ delta }) + '\n')
        }
        return res.end('{"done":true}\n')
      }
      const result = (await response.json()).choices?.[0]
      const answer = result?.message?.content
      if (result?.finish_reason !== 'stop' || typeof answer !== 'string' || !answer.trim())
        return send(502, { error: '没有收到完整结果，请重试。' })
      send(200, { answer:answer+sourceNotes(answer,result.message.annotations,result.message.server_tool_calls) })
    } catch (error) { send(502, { error: requestError(error) }) }
  })
}
export default defineConfig({
  worker: { format: "es" },
  build: {
    rolldownOptions: {
      input: ['index.html','arcana.html'].map(file=>fileURLToPath(new URL(file,import.meta.url)))
    }
  },
  plugins: [{ name: 'gitbrain-local-assist', configureServer: install, configurePreviewServer: install }]
})
