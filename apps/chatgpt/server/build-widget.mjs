import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { widgetHtml } from './index.mjs'

const dir = join(import.meta.dirname,'dist')
mkdirSync(dir,{recursive:true})
const html = widgetHtml()
writeFileSync(join(dir,'workspace-v11.html'),html)
console.log('workspace-v11.html', Buffer.byteLength(html), 'bytes')
