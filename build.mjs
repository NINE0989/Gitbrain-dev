import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=f=>readFileSync(f,'utf8').replaceAll('\r','')
const output=(f,s)=>process.argv.includes('--check')?assert.equal(read(f)===s,true,f+' 需重新生成'):writeFileSync(f,s)
const files=['graph','graph-ai','board','render','storage','growth','actions','gestures','mount']
const js='const ICONS='+read('src/icons.json')+';\nconst CSS='+JSON.stringify(read('src/style.css'))+';\n'+files.map(f=>read('src/'+f+'.js')).join('\n')
new Function(js)
assert(!js.includes('</script>'))
output('index.html',`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';base-uri 'none';form-action 'none'">
<title>GitBrain · 对话画布</title><!-- ${read('LICENSE-icons.txt')} -->
<style>html,body,#root{height:100%;width:100%;margin:0;overflow:hidden;color-scheme:dark light;background:light-dark(#f4f6f9,#101216)}</style></head>
<body><div id="root"></div><script>(()=>{'use strict';
${js}
const page=startCanvas(document.getElementById('root').attachShadow({mode:'open'}),null);page.show()
})()</script></body></html>
`)
if(!process.argv.includes('--web')){
 const id='dsh-gitbrain-canvas'
 const client=read('src/client.template.js').replace('__BRIDGE_INJECT__',"'connection'").replace('__BRIDGE__',()=>read('src/client-bridge.js')).replace('__CANVAS_APP__',()=>js)
 new Function(client)
 assert(!/__BRIDGE__|__CANVAS_APP__|__BRIDGE_INJECT__/.test(client))
 const manifest={name:id,version:'0.1.1',description:'GitBrain · 对话画布',private:true,type:'module',main:'./host.js',engines:{dsh:'0.3.0-rc.1'},
 exports:{'.':'./host.js','./client':'./client.js','./package.json':'./package.json','./cordis.patch.yml':'./cordis.patch.yml'},
 dsh:{manifestVersion:1,bundle:{patch:'./cordis.patch.yml'},client:{platform:'web',inject:['@deepseek-ai/dsh-client-connection','@deepseek-ai/dsh-client-ui-layout','@deepseek-ai/dsh-client-ui-renderer','@deepseek-ai/dsh-client-ui-conversation','@deepseek-ai/dsh-api-session-controller']}}}
 mkdirSync('package',{recursive:true})
 for(const [name,body] of Object.entries({'package.json':JSON.stringify(manifest,null,2)+'\n','host.js':read('src/host.js'),'client.js':client,'LICENSE-icons.txt':read('LICENSE-icons.txt'),'cordis.patch.yml':'- insert:\n    - id: gitbrain-canvas\n      name: '+id+'\n'}))output('package/'+name,body)
}
console.log('Canvas',js.length,process.argv.includes('--check')?'verified':'built')
