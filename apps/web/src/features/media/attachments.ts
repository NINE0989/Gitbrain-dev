/// <reference types="vite/client" />
import type {Attachment} from '@gitbrain/runtime'
import {checkImage,dataURL,imageTypes} from './images.ts'

const textExtensions=['txt','md','markdown','csv','tsv','json','log','yaml','yml','xml','js','ts','py','css','html']
export const accept=[imageTypes,'.pdf',...textExtensions.map(e=>'.'+e)].join(',')
const textLimit=24000
const bytesLimit=8*1024*1024

async function pdfText(file:File) {
  const [pdf,{default:worker}]=await Promise.all([
    import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ])
  pdf.GlobalWorkerOptions.workerSrc=worker
  const task=pdf.getDocument({data:await file.arrayBuffer(),disableFontFace:true})
  try {
    const doc=await task.promise
    if (doc.numPages>100) throw Error('PDF 超过 100 页，请拆分后添加。')
    let text=''
    for (let i=1;i<=doc.numPages;i++) {
      const page=await doc.getPage(i)
      const {items}=await page.getTextContent()
      text+=items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':' '):'').join('')+'\n'
      if (text.length>textLimit) break
    }
    if (!text.trim()) throw Error('PDF 中未找到文字，扫描页请作为图片添加。')
    return text.trim()
  } catch(error) {
    if (error instanceof Error && error.message.startsWith('PDF ')) throw error
    throw Error('无法提取 PDF 文字，请检查文件是否加密或损坏。')
  } finally {await task.destroy()}
}

export async function attach(existing:Attachment[],files:File[]) {
  if (existing.length+files.length>6) throw Error('每轮最多添加 6 个附件。')
  let bytes=0,chars=0
  for (const file of existing) {
    if (file.kind==='text') chars+=file.data.length
    else bytes+=atob(file.data.split(',')[1]!).length
  }
  const output=existing.slice()
  for (const file of files) {
    const name=file.name.slice(0,255)
    if (file.size>bytesLimit) throw Error('单个附件最大 8 MB。')
    if (file.type.startsWith('image/')) {
      bytes+=file.size
      if (bytes>bytesLimit) throw Error('图片合计不能超过 8 MB。')
      await checkImage(file)
      output.push({name,kind:'image',data:await dataURL(file)})
      continue
    }
    const extension=name.split('.').pop()!.toLowerCase()
    let data:string
    if (extension==='pdf') data=await pdfText(file)
    else {
      if (!textExtensions.includes(extension)) throw Error('请选择图片、PDF、Markdown、TXT、CSV、JSON 或代码文件。')
      try {data=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
      catch {throw Error('请使用 UTF-8 编码的文字附件。')}
    }
    if (!data.trim() || data.includes('\0')) throw Error('附件缺少可读文字。')
    chars+=data.length
    if (chars>textLimit) throw Error('文字附件共限 24000 字，请拆分后再试。')
    output.push({name,kind:'text',data})
  }
  return output
}
