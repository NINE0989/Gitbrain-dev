import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {join,resolve,basename,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'

const source='https://github.com/NINE0989/Gitbrain-dev.git'
const branch='codex/gitbrain-marketplace'
const market='gitbrain-team'
const command=promisify(execFile)
// Codex does not necessarily forward CODEX_HOME to plugin subprocesses.
// Never let a plugin installed in another profile upgrade the default profile.
export function profile(dir){
  const home=resolve(dir,'../../../../..')
  if(dirname(dir)!==join(home,'plugins','cache',market,'gitbrain')||!versionPattern.test(basename(dir)))
    throw Error('无法定位当前插件的安装目录。')
  return home
}
const versionPattern=/^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-rc\.(\d{1,6}))?$/
export function compare(a,b){
  function parts(v){
    const m=versionPattern.exec(v)
    if(!m)throw Error('版本号格式异常，已停止更新。')
    return [Number(m[1]),Number(m[2]),Number(m[3]),Number(m[4]??1000000)]
  }
  const x=parts(a),y=parts(b)
  for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i]
  return 0
}

async function run(exe,args,timeout=15000){
  const {stdout}=await command(exe,args,{
    windowsHide:true,timeout,maxBuffer:512*1024,
    env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}
  })
  return stdout.trim()
}
const git=(...args)=>run('git.exe',args,30000)
async function codex(...args){
  const {stdout}=await command('codex.exe',['plugin',...args],{
    windowsHide:true,timeout:60000,maxBuffer:512*1024,
    env:{...process.env,CODEX_HOME:profile(import.meta.dirname),GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}
  })
  return stdout.trim()
}

async function installed(){
  try{
    const list=JSON.parse(await codex('list','-m',market,'--json'))
    const p=list.installed.find(row=>row.pluginId==='gitbrain@gitbrain-team')
    if(p?.marketplaceSource?.sourceType!=='git'||p.marketplaceSource.source!==source)throw Error()
    const root=resolve(p.source.path,'../..')
    let ref
    try{ref=JSON.parse(await readFile(join(root,'.codex-marketplace-install.json'),'utf8')).ref_name}
    catch{ref=await git('-C',root,'branch','--show-current')}
    if(ref!==branch||!versionPattern.test(p.version))throw Error()
    return p.version
  }catch{throw Error('无法确认本机安装。请检查 Codex、Git 和 GitBrain Team 的安装来源及分支。')}
}

async function latest(){
  // Fetch a private snapshot with no checkout. Never run code from the release notes.
  const dir=await mkdtemp(join(tmpdir(),'gitbrain-release-'))
  try{
    await git('init','--bare','--quiet',dir)
    await git('-C',dir,'fetch','--quiet','--depth=1','--no-tags',source,'refs/heads/'+branch)
    const show=path=>git('-C',dir,'show','FETCH_HEAD:plugins/gitbrain/'+path)
    const revision=await git('-C',dir,'rev-parse','FETCH_HEAD')
    const meta=JSON.parse(await show('.codex-plugin/plugin.json'))
    if(meta.name!=='gitbrain'||!versionPattern.test(meta.version))throw Error()
    // The last pre-updater build has no release.json.
    if(meta.version==='0.24.2')return {revision,latest:meta.version,notes:['修复 Windows 上运行中的插件无法卸载的问题。']}
    const release=JSON.parse(await show('release.json'))
    if(release.version!==meta.version||!Array.isArray(release.notes)||!release.notes.length||
      release.notes.length>12||release.notes.some(n=>typeof n!=='string'||!n.trim()||n.length>300))throw Error()
    return {revision,latest:release.version,notes:release.notes}
  }catch{throw Error('无法获取团队版本说明。请检查网络、GitHub 仓库权限和发布文件，再重试。')}
  finally{await rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>{})}
}
async function head(){
  try{return (await git('ls-remote','--exit-code',source,'refs/heads/'+branch)).split(/\s/)[0]}
  catch{throw Error('无法复核团队版本，请联网后重新检查。')}
}
const upgrade=()=>codex('marketplace','upgrade',market)
export function updater(running,io={installed,latest,head,upgrade}){
  const checks=new Map()
  let busy=false
  return async ({action,token,ticket})=>{
    if(busy)throw Error('正在检查或更新，请稍后再试。')
    busy=true
    try{
      const prior=checks.get(token)
      checks.delete(token)
      for(const [id,c] of checks)if(c.expires<Date.now())checks.delete(id)
      if(action==='check'){
        const current=await io.installed()
        const {revision,latest,notes}=await io.latest()
        const result={running,current,latest,notes}
        if(compare(latest,current)>0&&compare(latest,running)>0&&!latest.includes('-rc.')){
          result.ticket=randomUUID()
          checks.set(token,{revision,result,expires:Date.now()+300000})
        }
        return result
      }
      if(action!=='install'||!ticket||prior?.result.ticket!==ticket||prior.expires<Date.now())
        throw Error('确认已过期，请重新检查更新。')
      const {result,revision}=prior
      if(await io.installed()!==result.current||await io.head()!==revision)
        throw Error('版本已变化，请重新检查并确认更新说明。')
      // Codex serializes marketplace changes and owns the installation directory.
      try{await io.upgrade()}catch{/* A concurrent automatic refresh can win the race. */}
      const current=await io.installed()
      if(current!==result.latest)throw Error('未确认目标版本已安装。请检查网络和 Git 权限，再重新检查版本。')
      return {running,current,latest:current,notes:result.notes,updated:true}
    }finally{busy=false}
  }
}
