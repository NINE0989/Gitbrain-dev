import { execFile } from 'node:child_process'
import { Agent, request } from 'node:https'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { promisify } from 'node:util'

const run = promisify(execFile)
const local = new Set(['localhost', '127.0.0.1', '[::1]'])

// Only inherit an explicitly enabled, static loopback proxy. Never execute a PAC file.
export function windowsProxy(settings) {
  if (!/^\s*ProxyEnable\s+REG_DWORD\s+0x1\s*$/im.test(settings)) return
  const value = /^\s*ProxyServer\s+REG_SZ\s+(\S+)\s*$/im.exec(settings)?.[1]
  const address = value?.includes('=') ? value.split(';').find(p=>/^https=/i.test(p))?.slice(6) : value
  if (!address || !/^(?:http:\/\/)?(?:127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/i.test(address)) return
  try {
    const url = new URL(address.includes('://') ? address : 'http://' + address)
    if (url.port !== '0') return url.origin
  } catch { /* Invalid proxy port. */ }
}

async function systemProxy() {
  if (process.platform !== 'win32' || !process.env.SystemRoot) return
  try {
    const { stdout } = await run(join(process.env.SystemRoot,'System32','reg.exe'),
      ['query','HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      {windowsHide:true,timeout:1500})
    return windowsProxy(stdout)
  } catch { return undefined }
}

// Keep proxy selection local to this request. Direct requests retain fetch's normal
// certificate validation. No automatic POST retries, even on a dropped stream.
export async function providerRequest(endpoint, options, override) {
  const url = new URL(endpoint)
  const direct = () => fetch(url,{...options, redirect:'error'})
  if (url.protocol !== 'https:' || local.has(url.hostname)) return direct()
  const proxy = override ?? process.env.https_proxy ?? process.env.HTTPS_PROXY ?? await systemProxy()
  if (!proxy && override !== 'direct') return direct()
  const proxyEnv = proxy === 'direct' ? {} : {
    HTTPS_PROXY: proxy, NO_PROXY: process.env.no_proxy ?? process.env.NO_PROXY
  }
  const agent = new Agent({proxyEnv, keepAlive:false})
  return new Promise((resolve,reject)=>{
    const req = request(url, { agent, method:'POST', headers:options.headers, signal:options.signal }, res=>{
      const status = res.statusCode
      if (status !== 200) {
        res.destroy()
        resolve(new Response(null,{status}))
        return
      }
      resolve(new Response(Readable.toWeb(res),{status}))
    })
    req.on('error',reject)
    req.end(options.body)
  })
}

export function requestError(error) {
  const code = error.cause?.code || error.code
  if (error.name==='TimeoutError' || error.cause?.name==='TimeoutError' ||
    ['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','ABORT_ERR'].includes(code))
    return '连接模型服务超时，请检查网络和代理后重试。'
  if (['ENOTFOUND','EAI_AGAIN'].includes(code)) return '无法解析模型服务地址，请检查网络或接口地址。'
  if (code==='ECONNREFUSED') return '连接被拒绝，请检查本机代理或模型服务是否正在运行。'
  if (code?.includes('CERT') || code?.includes('SSL') || code?.includes('TLS'))
    return '安全连接失败，请检查模型服务或代理的证书。'
  return '无法连接模型服务，请检查接口地址和代理设置。'
}

export function statusError(status) {
  const messages = {
    400:'模型服务未接受本次请求，请检查模型名称和参数。',
    401:'模型服务鉴权失败，请检查 API 密钥。',
    402:'模型服务余额不足，请检查账户额度。',
    403:'当前账号无权访问该模型，请检查权限。',
    404:'未找到模型或接口，请检查模型名称和服务地址。',
    429:'模型请求过于频繁或额度受限，请稍后重试。'
  }
  return (messages[status] || '模型服务暂时无法完成请求，请稍后重试。') + '（HTTP ' + status + '）'
}
