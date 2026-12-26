// The MCP sandbox has no external worker URL. Use PDF.js's in-process worker.
import {getDocument} from 'pdfjs-dist/build/pdf.mjs'
import {WorkerMessageHandler} from 'pdfjs-dist/build/pdf.worker.min.mjs'
globalThis.pdfjsWorker={WorkerMessageHandler}

const encode=value=>new TextEncoder().encode(value)
const decode=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0))
export async function upload(call,title,kind,bytes){
  if(!bytes.length || bytes.length>(kind.startsWith('export-')?12000000:8388608))throw Error('文件为空或超过大小限制')
  const {id}=await call({op:'upload',title:title.slice(0,180),kind})
  try{
    let index=0
    for(let offset=0;offset<bytes.length;offset+=60000){
      const data=btoa(String.fromCharCode(...bytes.subarray(offset,offset+60000)))
      await call({op:'part',id,index:index++,data})
    }
    return await call({op:'finish',id,index})
  }catch(e){await call({op:'drop',id}).catch(()=>{});throw e}
}
export async function fetchFile(call,id){
  const first=await call({op:'chunk',id,index:0})
  const chunks=[decode(first.data)]
  for(let index=1;index<first.count;index++)chunks.push(decode((await call({op:'chunk',id,index})).data))
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}
export function pdfReader(bytes){
  return getDocument({data:bytes.slice(),isEvalSupported:false,useWasm:false,disableFontFace:true,
    useSystemFonts:true,maxImageSize:16000000,stopAtErrors:false})
}
export async function drawPage(doc,pageNumber,canvas){
  const page=await doc.getPage(pageNumber)
  const v=page.getViewport({scale:1})
  const viewport=page.getViewport({scale:Math.min(1350/v.width,1900/v.height,2)})
  canvas.width=viewport.width
  canvas.height=viewport.height
  await page.render({canvas,viewport}).promise
  const {items}=await page.getTextContent()
  return items.map(t=>t.str?t.str+(t.hasEOL?'\n':' '):'').join('').trim()
}
export async function imagePreview(bytes,canvas){
  const bitmap=await createImageBitmap(new Blob([bytes]))
  try{
    const scale=Math.min(1,1500/bitmap.width,2000/bitmap.height)
    canvas.width=Math.max(1,bitmap.width*scale)
    canvas.height=Math.max(1,bitmap.height*scale)
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  }finally{bitmap.close()}
}

// Embed a rasterized A4 page so Chinese text remains portable without a font server.
export async function pdfBytes(markdown){
  const parts=[],offsets=[0],pages=[]
  let size=0
  function add(value){
    const bytes=typeof value==='string'?encode(value):value
    parts.push(bytes)
    size+=bytes.length
  }
  function object(id,...content){
    offsets[id]=size
    add(id+' 0 obj\n')
    content.forEach(add)
    add('\nendobj\n')
  }
  add('%PDF-1.4\n')
  object(1,'<< /Type /Catalog /Pages 2 0 R >>')
  const canvas=document.createElement('canvas')
  canvas.width=1240
  canvas.height=1754
  const ctx=canvas.getContext('2d')
  let y
  function begin(){
    ctx.fillStyle='white'
    ctx.fillRect(0,0,1240,1754)
    ctx.fillStyle='#222'
    y=116
  }
  function finish(){
    const id=3+pages.length*3
    ctx.font='21px sans-serif'
    ctx.fillText('GitBrain     /     '+(pages.length+1),90,1685)
    const jpeg=decode(canvas.toDataURL('image/jpeg',.9).split(',')[1])
    const stream='q 595 0 0 842 0 0 cm /Sheet Do Q'
    pages.push(id+' 0 R')
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sheet '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>')
    object(id+1,'<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n',jpeg,'\nendstream')
    object(id+2,'<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')
    if(size>12000000)throw Error('PDF 过大，请分节点导出')
  }
  begin()
  for(const raw of markdown.split('\n')){
    const heading=/^#{1,6} /.test(raw)
    const line=raw.replace(/^#{1,6} /,'').replaceAll('**','')
    const font=(heading?'bold 35px':'26px')+' "Microsoft YaHei",sans-serif'
    ctx.font=font
    let buf='',width=0
    function flush(){
      if(y>1610){finish();begin();ctx.font=font}
      ctx.fillText(buf,90,y,1060)
      y+=heading?64:43
      buf='';width=0
    }
    for(const char of line){
      const w=ctx.measureText(char).width
      if(width+w>1050)flush()
      buf+=char;width+=w
    }
    flush()
  }
  finish()
  object(2,'<< /Type /Pages /Kids ['+pages.join(' ')+'] /Count '+pages.length+' >>')
  const start=size
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
  for(const n of offsets.slice(1))add(String(n).padStart(10,'0')+' 00000 n \n')
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n')
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}
export async function exportFile(call,title,format,text,local){
  const bytes=format==='md'?encode(text):await pdfBytes(text)
  if(!local)return (await upload(call,title,'export-'+format,bytes)).path
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([bytes],{type:format==='pdf'?'application/pdf':'text/markdown'}))
  link.download=title+'.'+format
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  return '已请求浏览器下载'
}
