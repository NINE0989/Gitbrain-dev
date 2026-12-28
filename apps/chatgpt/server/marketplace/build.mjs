import {buildSync} from 'esbuild'
import {copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {widgetHtml} from '../index.mjs'

const [output,version]=process.argv.slice(2)
if(!output || !/^\d+\.\d+\.\d+(-rc\.\d+)?$/.test(version))throw Error('Usage: node marketplace/build.mjs <market root> <version>')
const root=resolve(output)
process.chdir(resolve(import.meta.dirname,'..'))
const dest=join(root,'plugins/gitbrain')
const write=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,s)}
const json=(p,o)=>write(join(dest,p),JSON.stringify(o,null,2)+'\n')
const name='gitbrain'
json('../../.agents/plugins/marketplace.json',{name:'gitbrain-team',interface:{displayName:'GitBrain Team'},plugins:[{name,source:{source:'local',path:'./plugins/gitbrain'},policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'},category:'Productivity'}]})
const meta={name,version,description:'在 Codex 内编辑多节点文稿，划词追问、吸纳分支并审阅修改。Windows x64，首次运行可能从 nodejs.org 下载运行时。'}
json('plugin.json',meta)
const notes=JSON.parse(readFileSync('marketplace/notes.json','utf8'))
json('release.json',{version,notes})
json('.codex-plugin/plugin.json',{...meta,mcpServers:'./.mcp.json',interface:{
  displayName:'GitBrain',developerName:'GitBrain Team',category:'Productivity',
  brandColor:'#285348',logo:'./gitbrain.svg',composerIcon:'./gitbrain.svg',
  shortDescription:'多节点画布 · 支持导入旧稿 · Windows x64 · '+version,
  longDescription:'在 Codex 中创建、编辑和收束分支。打开 GitBrain 首页，点击「检查更新」查看版本说明并确认安装。',
  defaultPrompt:[
    '请使用 gitbrain24 的 open_home 打开 GitBrain 首页',
    '请使用 gitbrain24 打开首页，我要导入旧版文稿',
    '更新 GitBrain。请先核对当前安装版本，再执行 codex plugin marketplace upgrade gitbrain-team，核实并报告更新前后的版本。不要卸载或修改文稿。'
  ]
}})
const server={type:'stdio',command:'powershell.exe',cwd:'.',args:['-NoLogo','-NoProfile','-NonInteractive','-File','./start.ps1'],startup_timeout_sec:120}
for(const f of ['.mcp.json','mcp.json'])json(f,{mcpServers:{gitbrain24:server}})
copyFileSync('marketplace/start.ps1',join(dest,'start.ps1'))
copyFileSync('marketplace/pick.ps1',join(dest,'pick.ps1'))
copyFileSync('../../web/public/gitbrain.svg',join(dest,'gitbrain.svg'))
const files=[]
const html=widgetHtml(files)
if(!html.includes('absorb-dialog'))throw Error('Missing absorption UI')
write(join(dest,'workspace.html'),html.replace('<div class="brand">','<div class="brand" title="GitBrain '+version+' · 团队插件">'))
const result=buildSync({entryPoints:['stdio.mjs'],bundle:true,platform:'node',target:'node24',format:'esm',metafile:true,legalComments:'inline',
  define:{'import.meta.main':'false','import.meta.gitbrainVersion':JSON.stringify(version)},
  banner:{js:"import {createRequire as gbRequire} from 'node:module';const require=gbRequire(import.meta.url);"},
  outfile:join(dest,'server.mjs')})
files.push(...Object.keys(result.metafile.inputs))
const seen=new Set(),notices=[]
for(const file of files.sort()){
  if(!file.includes('node_modules/'))continue
  let dir=dirname(resolve(file))
  while(dir.includes('node_modules')){
    if(existsSync(join(dir,'package.json'))){
      const p=JSON.parse(readFileSync(join(dir,'package.json'),'utf8'))
      if(p.name && p.version){
        const id=p.name+'@'+p.version
        if(!seen.has(id)){
          seen.add(id)
          const lic=readdirSync(dir).filter(n=>/^(license|licence|copying|notice)([.\-]|$)/i.test(n))
          if(!lic.length)console.warn('No separate license:',id,p.license)
          notices.push([id,p.license,...lic.map(n=>readFileSync(join(dir,n),'utf8'))].join('\n'))
        }
        break
      }
    }
    dir=dirname(dir)
  }
}
write(join(dest,'THIRD-PARTY-NOTICES.txt'),notices.sort().join('\n\n'))
console.log('GitBrain',version,'packages:',seen.size)
