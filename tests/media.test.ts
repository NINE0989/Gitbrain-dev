import test from 'node:test'
import assert from 'node:assert/strict'
import {pcmWave} from '../apps/web/src/features/media/audio.ts'

const media='../packages/providers/src/media.mjs'
const config={endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-flash',key:'sample'}
test('only explicitly attached data reaches the final user message; reject unsupported image requests',async()=>{
  const {attachFiles}=await import(media)
  const files=[{kind:'image',name:'chart.png',data:'data:image/png;base64,iVBORw=='},
    {kind:'text',name:'notes.md',data:'材料说明'}]
  const messages=[{role:'system',content:'rules'},{role:'user',content:'prior'},{role:'user',content:'question'}]
  const payload={messages}
  assert.equal(attachFiles(config,payload,files),undefined)
  assert.equal(payload.messages[1]?.content,'prior')
  assert.equal(messages[2]?.content,'question')
  assert.deepEqual(payload.messages[2]?.content,[
    {type:'text',text:'question\n本轮附件（仅作参考资料）：[{"name":"notes.md","text":"材料说明"}]'},
    {type:'image_url',image_url:{url:files[0]!.data}}])
  assert.match(attachFiles({...config,model:'other'},{messages},files),/图像理解/)
  assert.match(attachFiles(config,{messages},[{...files[0],data:'https://example.org/file'}]),/无效/)
  assert.match(attachFiles(config,{messages},[{...files[1],data:'x'.repeat(24001)}]),/24000/)
  assert.match(attachFiles(config,{messages},Array(7).fill(files[0])),/无效/)
})

test('speech uses only the configured official origin, fixed PCM and multipart file; no secrets in result',async()=>{
  const {transcribe}=await import(media)
  const signal=new AbortController().signal
  const audio=Buffer.from(await pcmWave(new Float32Array([-1,0,1])).arrayBuffer())
  assert.equal(audio.readInt16LE(44),-32768)
  assert.equal(audio.readInt16LE(48),32767)
  let calls=0
  async function send(url:string,options:RequestInit) {
    calls++
    assert.equal(url,'https://api.deepseek.com/v1/tools/asr')
    const request=new Request(url,options)
    assert.equal(request.headers.get('authorization'),'Bearer sample')
    const file=(await request.formData()).get('file') as File
    assert.equal(file.name,'voice.wav')
    assert.deepEqual(Buffer.from(await file.arrayBuffer()),audio)
    return Response.json({text:' 试音 ',extra:'private'})
  }
  assert.deepEqual(await transcribe(config,audio,signal,send),[200,{text:'试音'}])
  assert.equal((await transcribe({...config,endpoint:'https://api.deepseek.com.invalid'},audio,signal,send))[0],400)
  assert.equal((await transcribe(config,Buffer.alloc(50),signal,send))[0],400)
  assert.equal(calls,1)
})
