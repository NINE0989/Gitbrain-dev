// Only check the team's public channel. No user data, cookies or model calls.
const manifest='https://raw.githubusercontent.com/NINE0989/Gitbrain-dev/dsh-dist/latest.json'
const version=/^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/
export function isUpgrade(current,next){
  if(![current,next].every(v=>typeof v==='string' && version.test(v)))return false
  const a=current.split('.').map(Number),b=next.split('.').map(Number)
  const i=b.findIndex((n,i)=>n!==a[i])
  return i>=0 && b[i]>a[i]
}

export function updateHandler(current,request=fetch){
  let inFlight
  async function read(){
    const r=await request(manifest,{credentials:'omit',redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(8000),headers:{accept:'application/json'}})
    if(!r.ok || !r.body || Number(r.headers.get('content-length'))>4096)throw Error('manifest')
    const reader=r.body.getReader()
    let bytes=0,text=''
    const decoder=new TextDecoder()
    try{
      for(;;){
        const {value,done}=await reader.read()
        if(done)break
        if((bytes+=value.byteLength)>4096)throw Error('size')
        text+=decoder.decode(value,{stream:true})
      }
    }finally{await reader.cancel()}
    const entry=JSON.parse(text+decoder.decode())
    if(entry.name!=='dsh-gitbrain'||typeof entry.version!=='string'||!version.test(entry.version)||
      !/^[a-f0-9]{64}$/.test(entry.sha256))throw Error('manifest')
    return {current,latest:entry.version,available:isUpgrade(current,entry.version)}
  }
  return async req=>{
    const respond=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}})
    if(req.headers.get('x-gitbrain')!=='panel')return respond({},403)
    if(process.env.GITBRAIN_TRIAL==='1')return respond({trial:true,current})
    try{
      inFlight??=read().finally(()=>{inFlight=undefined})
      return respond(await inFlight)
    }catch{return respond({current,error:'offline'})}
  }
}
