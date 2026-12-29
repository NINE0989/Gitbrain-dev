// Build the same Web tree as an authenticated, self-contained dsh panel.
// No dev server, model weights, .env or private profile files in this package.
import { build } from 'vite'
import { graphite } from './theme.mjs'
import { cp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

process.chdir(import.meta.dirname)
const pkg=JSON.parse(await readFile('plugin/package.json','utf8'))
const out=resolve('dist/package')
const web=resolve(out,'web')
const common={configFile:false,envDir:false,publicDir:false,logLevel:'warn'}
await mkdir(out,{recursive:true})
await cp('plugin',out,{recursive:true})
await cp('README.md',resolve(out,'README.md'))
await build({...common,root:resolve('../web'),base:'./',worker:{format:'es'},
  resolve:{alias:{'@gitbrain/local-inference':resolve('keyword-only.mjs')}},
  css:{postcss:{plugins:[graphite()]}},
  plugins:[{name:'dsh-no-external-media',enforce:'pre',
    resolveId(id){ if(id.endsWith('/media/useMedia.tsx')) return resolve('panel-media.mjs') }
  },{name:'dsh-project',enforce:'pre',
    resolveId(id,importer){
      if(id==='gitbrain:panel-storage' || (id==='idb' && importer?.includes('/web/src/')))
        return resolve('panel-storage.mjs')
    },
    transform(code,id){
      if(!id.includes('/web/src/') || !/\.tsx?$/.test(id)) return
      // Bind only editor modules. Host windows, the Web build and third-party
      // libraries keep their native browser globals.
      const imports=['localStorage','sessionStorage'].filter(name=>code.includes(name))
      const events=/window\.(add|remove)EventListener\((['"])storage\2/g
      if(events.test(code)){
        imports.push('projectEvents')
        code=code.replace(events,'projectEvents.$1EventListener($2storage$2')
      }
      if(id.endsWith('/adapters/Archive.tsx') || id.endsWith('/adapters/dsh.ts')) imports.push('projectFetch as fetch')
      if(imports.length) return "import {"+imports.join(',')+"} from 'gitbrain:panel-storage'\n"+code
    }
  },{name:'dsh-panel',
    transformIndexHtml(html){return html.replace(/<link\s+rel="icon"[^>]*>/,'').replace('<html ', '<html data-dsh="true" data-gb-version="'+pkg.version+'" ')}
  }],
  build:{license:{fileName:"assets/THIRD-PARTY.txt"},outDir:web,emptyOutDir:true,chunkSizeWarningLimit:1500}})
await cp('../web/public/fonts',resolve(web,'fonts'),{recursive:true})
const files=(await readdir(web,{recursive:true,withFileTypes:true})).filter(f=>f.isFile())
  .map(f=>resolve(f.parentPath,f.name).slice(web.length+1).replaceAll('\\','/')).sort()
await writeFile(resolve(out,'assets.json'),JSON.stringify(files))
for(const [entry,name,format] of [['host.mjs','index','es'],['client.mjs','client','iife']]){
  await build({...common,build:{outDir:out,emptyOutDir:false,minify:false,target:'es2023',
    rolldownOptions:{external:/^node:/},
    lib:{name:'GitBrain',entry:resolve(entry),formats:[format],fileName:()=>name+'.js'}}})
}
const args=['pack','--silent','--ignore-scripts','--pack-destination','..']
if(process.platform==='win32') execFileSync('cmd.exe',['/d','/c','npm.cmd',...args],{cwd:out})
else execFileSync('npm',args,{cwd:out})
console.log('Built',pkg.name+'-'+pkg.version+'.tgz',files.length,'assets')
