// Promote a public dsh release. Only the tarball and the version manifest
// enter dsh-dist. A non-forced push changes both paths in one commit.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {isUpgrade} from './updates.mjs'

const {name,version}=JSON.parse(readFileSync(new URL('./plugin/package.json',import.meta.url),'utf8'))
if(name!=='dsh-gitbrain'||!isUpgrade('0.0.0',version))throw Error('Invalid release identity')
const tag='dsh-v'+version
const file=name+'-'+version+'.tgz'
const repository='NINE0989/Gitbrain-dev'
const ref='refs/heads/dsh-dist'
const remote='https://github.com/'+repository+'.git'
const check=process.argv[2]==='--check'
if(!check && process.argv[2]!=='--publish')throw Error('Use --check or --publish')

const binary=readFileSync(new URL('./dist/'+file,import.meta.url))
const sha256=createHash('sha256').update(binary).digest('hex')
const metadata=JSON.stringify({name,version,sha256})+'\n'
const response=await fetch('https://api.github.com/repos/'+repository+'/releases/tags/'+tag,
  {signal:AbortSignal.timeout(20000),redirect:'error'})
if(!response.ok)throw Error('Release not available: '+response.status)
const release=await response.json()
const asset=release.assets?.find(a=>a.name===file)
if(release.draft||release.tag_name!==tag||asset?.state!=='uploaded'||asset.digest!=='sha256:'+sha256)
  throw Error('Local artifact differs from the public release. Nothing published.')

const dir=mkdtempSync(join(tmpdir(),'gb-channel-'))
function git(args,input){
  return execFileSync('git',args,{cwd:dir,input,encoding:'utf8',windowsHide:true,timeout:100000}).trim()
}
try{
  git(['init','--bare','--quiet'])
  const base=git(['ls-remote',remote,ref]).split(/\s/)[0]
  let same=false
  if(base){
    git(['fetch','--quiet','--no-tags',remote,ref])
    const previous=JSON.parse(git(['show',base+':latest.json']))
    if(previous.name!==name)throw Error('Unexpected distribution branch')
    same=previous.version===version && previous.sha256===sha256
    if(!same&&!isUpgrade(previous.version,version))throw Error('Refusing downgrade or replacement')
  }
  if(same||check){
    console.log(same?'Already published':'Ready to publish',version,sha256)
  }else{
    const blob=data=>git(['hash-object','-w','--stdin'],data)
    const tree=git(['mktree'],'100644 blob '+blob(binary)+'\t'+name+'.tgz\n100644 blob '+blob(metadata)+'\tlatest.json\n')
    // Use the reviewed project identity, not the machine-wide Git identity.
    const identity=key=>execFileSync('git',['config','--get',key],{cwd:import.meta.dirname,encoding:'utf8',windowsHide:true}).trim()
    const author=identity('user.name'),email=identity('user.email')
    if(!/^[a-z0-9-]+$/i.test(author)||!email.endsWith('@users.noreply.github.com'))
      throw Error('Configure a project-local GitHub handle and noreply email before publishing')
    for(const role of ['AUTHOR','COMMITTER']){
      process.env['GIT_'+role+'_NAME']=author
      process.env['GIT_'+role+'_EMAIL']=email
    }
    const commit=git(['commit-tree',tree,...base?['-p',base]:[],'-m','Publish '+tag])
    git(['push',remote,commit+':'+ref])
    console.log('Published',version,sha256,commit)
  }
}finally{
  rmSync(dir,{recursive:true,force:true})
}
