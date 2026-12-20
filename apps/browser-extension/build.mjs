import {build} from 'esbuild'
import {copyFile} from 'node:fs/promises'

await build({entryPoints:['popup.ts'],outfile:'dist/popup.js',bundle:true,target:'es2022'})
for(const file of ['manifest.json','popup.html']) await copyFile(file,'dist/'+file)
