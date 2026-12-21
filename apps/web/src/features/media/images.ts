import { Image as ImageNode } from '@tiptap/extension-image'
import { openDB } from 'idb'
import type { Editor, JSONContent } from '@tiptap/react'
import { exportName } from '../document/workspace.ts'

const formats = new Map([['image/png','png'],['image/jpeg','jpg'],['image/webp','webp'],['image/gif','gif']])
export const imageTypes=[...formats.keys()].join(',')
const local=/^assets\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/
const embedded=/^data:image\/(?:png|jpeg|webp|gif);base64,/i

// Blobs live outside of localStorage, source text, undo steps and model context.
// Versions and forks share immutable references, even after an image is removed.
function connect() {
  return openDB('gitbrain-images',1,{upgrade(db){ db.createObjectStore('files') }})
}
let database:ReturnType<typeof connect>|undefined
async function read(src:string):Promise<Blob> {
  const file=await (await (database??=connect())).get('files',src)
  if (!(file instanceof Blob)) throw Error('本机缺少文稿图片，请重新插入后再导出。')
  return file
}

export async function checkImage(file:File) {
  if (!formats.has(file.type) || file.size>8*1024*1024)
    throw Error('请选择 8 MB 以内的 PNG、JPEG、WebP 或 GIF 图片。')
  const url=URL.createObjectURL(file)
  const img=new Image()
  try {
    img.src=url
    await img.decode()
  } catch {throw Error('图片无法读取，请检查格式。')}
  finally {URL.revokeObjectURL(url)}
}

export async function storeImages(files:File[]) {
  if (!files.length || files.length>6) throw Error('一次可插入 1–6 张图片。')
  for (const file of files) await checkImage(file)
  const images=files.map(file=>({
    type:'image',attrs:{src:'assets/'+crypto.randomUUID()+'.'+formats.get(file.type),
      alt:file.name.replace(/\.[^.]+$/,'').replace(/[\[\]\\|$"\r\n]/g,' ').trim() || '图片'}
  }))
  const db=await (database??=connect())
  const tx=db.transaction('files','readwrite')
  await Promise.all([...images.map((image,i)=>tx.store.add(files[i],image.attrs.src)),tx.done])
  return images
}

export function dataURL(blob:Blob) {
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(Error('无法读取文件。'))
    reader.onload=()=>resolve(String(reader.result))
    reader.readAsDataURL(blob)
  })
}

export const DocumentImage=ImageNode.extend({
  addNodeView(){
    return ({node})=>{
      const dom=document.createElement('span')
      dom.className='doc-image'
      const img=new Image()
      const src=String(node.attrs.src)
      img.alt=node.attrs.alt || '图片'
      img.title=node.attrs.title || ''
      img.referrerPolicy='no-referrer'
      let url='',dead=false
      const failed=()=>{dom.textContent='图片不可用 · '+img.alt}
      function show(value:string) {
        img.onerror=failed
        img.src=value
        dom.replaceChildren(img)
      }
      if (local.test(src)) {
        dom.textContent='正在读取图片…'
        void read(src).then(blob=>{if(!dead) show(url=URL.createObjectURL(blob))}).catch(failed)
      } else if (embedded.test(src)) show(src)
      else if (/^https?:\/\//i.test(src) && URL.canParse(src)) {
        // Never let a generated answer load a tracking pixel automatically.
        const load=document.createElement('button')
        load.type='button'
        load.textContent='加载外部图片 · '+new URL(src).hostname
        load.title=img.alt
        load.onclick=()=>show(src)
        dom.append(load)
      } else failed()
      return {dom,stopEvent:e=>e.target instanceof HTMLButtonElement,
        destroy(){dead=true;if(url) URL.revokeObjectURL(url)}}
    }
  }
}).configure({inline:true})

export function localImages(doc:JSONContent) {
  const refs=new Set<string>()
  function visit(node:JSONContent) {
    if (node.type==='image' && local.test(node.attrs?.src)) refs.add(node.attrs!.src)
    node.content?.forEach(visit)
  }
  visit(doc)
  return refs
}

export async function downloadNode(title:string, text:string, refs:Set<string>, archive=false) {
  const name=exportName(title)
  const files:Record<string,Uint8Array>={}
  const urls=new Map<string,string>()
  for (const src of refs) {
    const file=await read(src)
    if (archive) files[src]=new Uint8Array(await file.arrayBuffer())
    else urls.set(src,await dataURL(file))
  }
  let blob:Blob
  if (archive) {
    const {zipSync,strToU8}=await import('fflate')
    files[name]=strToU8(text)
    blob=new Blob([zipSync(files,{level:0}) as Uint8Array<ArrayBuffer>],{type:'application/zip'})
  } else {
    const portable=text.replace(/(!\[(?:\\.|[^\]\\\n])*\]\(\s*)(assets\/[\w.-]+)(?=[\s)])/g,
      (_,prefix,src)=>prefix+(urls.get(src) ?? src))
    blob=new Blob([portable],{type:'text/markdown;charset=utf-8'})
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=archive?name.slice(0,-3)+'.zip':name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

export function insertImages(editor:Editor, images:JSONContent[], pos?:number) {
  const range=pos ?? editor.state.selection.from
  if (!editor.chain().focus().insertContentAt(range,images).run()) throw Error('请在正文段落中插入图片。')
}
