import test from 'node:test'
import assert from 'node:assert/strict'

const path='../apps/web/transport.mjs'
const {windowsProxy,requestError,statusError}=await import(path)

test('inherit enabled Windows loopback HTTPS proxy only',()=>{
  const settings=(server:string, enabled=1)=>'   ProxyEnable   REG_DWORD    0x'+enabled+'\r\n   ProxyServer   REG_SZ    '+server+'\r\n'
  assert.equal(windowsProxy(settings('127.0.0.1:7890')),'http://127.0.0.1:7890')
  assert.equal(windowsProxy(settings('http=127.0.0.1:8001;https=localhost:8002')),'http://localhost:8002')
  assert.equal(windowsProxy(settings('127.0.0.1:7890',0)),undefined)
  for (const value of ['http=localhost:3128','localhost:99999','example.com:7890','127.0.0.1:7890@remote:90','socks5://localhost:7890'])
    assert.equal(windowsProxy(settings(value)),undefined)
})

test('report actionable network failures without exposing credentials or proxy details',()=>{
  const e=Object.assign(new Error('token=secret'),{cause:{code:'UND_ERR_CONNECT_TIMEOUT'}})
  assert.match(requestError(e),/超时/)
  assert.doesNotMatch(requestError(e),/secret/)
  assert.match(requestError({code:'ECONNREFUSED'}),/拒绝/)
  assert.match(statusError(401),/鉴权/)
  assert.match(statusError(429),/频繁/)
})
