// Normalize browser-specific MediaRecorder output (WebM, MP4 etc.) to the
// same little-endian mono PCM format on every platform.
export function pcmWave(samples:Float32Array) {
  const size=samples.length*2
  const data=new ArrayBuffer(44+size)
  const view=new DataView(data)
  const string=(offset:number,value:string)=>{
    for(let i=0;i<value.length;i++) view.setUint8(offset+i,value.charCodeAt(i))
  }
  string(0,'RIFF')
  view.setUint32(4,size+36,true)
  string(8,'WAVEfmt ')
  view.setUint32(16,16,true)
  view.setUint16(20,1,true)
  view.setUint16(22,1,true)
  view.setUint32(24,16000,true)
  view.setUint32(28,32000,true)
  view.setUint16(32,2,true)
  view.setUint16(34,16,true)
  string(36,'data')
  view.setUint32(40,size,true)
  samples.forEach((sample,i)=>{
    view.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.round(sample*32768))),true)
  })
  return new Blob([data],{type:'audio/wav'})
}

export async function record(signal:AbortSignal,started:(finish:()=>void)=>void) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==='undefined')
    throw Error('无法录音，请使用支持麦克风的浏览器并在本机或 HTTPS 下访问。')
  const result=await fetch('/api/model',{signal,cache:'no-store'})
  const model=await result.json()
  if (!model.ready) throw Error('请先在设置中配置模型服务。')
  if (model.host!=='api.deepseek.com') throw Error('当前服务未接入语音识别，请切换到 DeepSeek。')
  signal.throwIfAborted()
  const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}})
  const chunks:Blob[]=[]
  try {
    signal.throwIfAborted()
    const recorder=new MediaRecorder(stream)
    const stop=()=>{if(recorder.state!=='inactive') recorder.stop()}
    const timeout=setTimeout(stop,119000)
    signal.addEventListener('abort',stop)
    try {
      await new Promise<void>((resolve,reject)=>{
        recorder.ondataavailable=e=>chunks.push(e.data)
        recorder.onstop=()=>resolve()
        recorder.onerror=()=>reject(Error('录音失败，请重试。'))
        recorder.start()
        started(stop)
      })
    } finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort',stop)
    }
  } finally {stream.getTracks().forEach(t=>t.stop())}
  signal.throwIfAborted()
  return new Blob(chunks)
}

export async function recognize(recording:Blob,signal:AbortSignal) {
  const decoder=new OfflineAudioContext(1,1,16000)
  const buffer=await decoder.decodeAudioData(await recording.arrayBuffer())
  signal.throwIfAborted()
  if (buffer.duration<.2) throw Error('录音太短，请再说一次。')
  const body=pcmWave(buffer.getChannelData(0).subarray(0,120*16000))
  const response=await fetch('/api/transcribe',{method:'POST',body,signal,redirect:'error'})
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw Error('语音转写接口不可用，请检查本机服务是否已更新。')
  const result=await response.json()
  if (!response.ok || !result.text) throw Error(result.error || '未识别到语音。')
  return String(result.text)
}
