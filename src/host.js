// Host half for dsh 0.3.0-rc.1. Only the authenticated owner can request
// one text response. This service does not read the current session or composer.
import {createRequire} from 'node:module';
import {isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';

const protocolName = '@deepseek-ai/dsh-typert-protocol';
const endpoint = 'gitbrainCanvas';
const inputLimit = 64000;
const outputLimit = 96000;
const timeoutMs = 120000;

async function loadProtocol() {
  // External plugins can be installed under a separate profile. Resolve the
  // host's published module from its entry point without copying Cordis.
  if (isAbsolute(process.argv[1] || '')) {
    try {
      const entry = createRequire(process.argv[1]).resolve(protocolName);
      return await import(pathToFileURL(entry).href);
    } catch {}
  }
  return import(protocolName);
}

async function catalog(llm) {
  const groups = await Promise.allSettled(llm.listProviders().map(async route => {
    const models = await llm.listModels(route.id);
    return models.filter(model => !model.inputModalities || model.inputModalities.includes('text'))
      .map(model => ({provider:route.id, model:model.id, label:(model.name || model.id)+' · '+(route.name || route.id)}));
  }));
  return groups.flatMap(group => group.status === 'fulfilled' ? group.value : []);
}

function failed(code) {
  if (['MISSING_CREDENTIALS','AUTH','ACCOUNT_TOKEN_INVALID','ACCOUNT_SIGN_IN_REQUIRED'].includes(code)) return {error:'auth'};
  if (['RATE_LIMIT','ACCOUNT_QUOTA','QUOTA'].includes(code)) return {error:'limit'};
  if (code === 'CONTEXT_WINDOW_EXCEEDED') return {error:'large'};
  return {error:'provider'};
}

async function answer(llm, payload, signal) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(key => !['provider','model','text'].includes(key))) return {error:'input'};
  const {provider,model,text} = payload;
  if (![provider,model,text].every(value => typeof value === 'string' && value.trim())) return {error:'input'};
  if (text.length > inputLimit) return {error:'large'};
  if (!(await catalog(llm)).some(row => row.provider === provider && row.model === model)) return {error:'route'};
  signal.throwIfAborted();
  // No sessionId, previous messages, tool history, plugins or agent loop.
  // Explicitly construct the allowlisted request. Never spread caller options.
  const messages = [{role:'user',content:[{type:'text',text}]}];
  const chunks = llm.stream({provider,model,messages,tools:[],maxTokens:4096,signal});
  let result = '';
  for await (const chunk of chunks) {
    signal.throwIfAborted();
    if (chunk.type === 'text-delta') {
      result += chunk.text;
      if (result.length > outputLimit) return {error:'partial'};
    }
    if (chunk.type === 'tool-call-delta') return {error:'tool'};
    if (chunk.type === 'finish') {
      if (chunk.reason?.kind === 'stop') return result.trim() ? {text:result} : {error:'empty'};
      if (chunk.reason?.kind === 'max-tokens') return {error:'partial'};
      if (chunk.reason?.kind === 'tool-calls') return {error:'tool'};
      if (chunk.reason?.kind === 'aborted') return {error:'aborted'};
      return failed(chunk.reason?.failure?.code);
    }
  }
  return {error:'partial'};
}

export const inject = ['typert','llm'];
export async function apply(ctx) {
  try {
    const {TypertRemoteService, Remote} = await loadProtocol();
    if (!TypertRemoteService || !Remote || ctx.get(endpoint)) return;
    let running = false;
    class CanvasText extends TypertRemoteService {
      static inject = ['typert','llm'];
      constructor(context) {
        super(context, endpoint);
        // The same stage-3 decorator initializers as @Remote without requiring
        // decorator syntax in the installed Node runtime. Keep parameter names
        // intact because the gateway resolves these methods by name.
        for (const name of ['models','ask','storage']) {
          Remote(this[name], {kind:'method', name, private:false, static:false,
            addInitializer:initialize => initialize.call(this)});
        }
      }
      async storage(payload, signal) {
        if (this.ctx.invocation?.peer?.principal?.kind !== 'owner') return {error:'owner'};
        return notes(payload,signal);
      }
      async models(signal) {
        if (this.ctx.invocation?.peer?.principal?.kind !== 'owner') return {error:'owner'};
        try {
          const models = await catalog(this.ctx.llm);
          return signal.aborted ? {error:'aborted'} : {models};
        } catch { return {error:'catalog'} }
      }
      async ask(payload, signal) {
        if (this.ctx.invocation?.peer?.principal?.kind !== 'owner') return {error:'owner'};
        if (running) return {error:'busy'};
        running = true;
        try {
          const active = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
          return await answer(this.ctx.llm, payload, active);
        } catch (error) {
          if (signal.aborted) return {error:'aborted'};
          if (error?.name === 'TimeoutError') return {error:'timeout'};
          return failed(error?.code);
        } finally {
          running = false;
        }
      }
    }
    ctx.plugin(CanvasText);
  } catch {
    // A build without the public gateway can still run the offline canvas.
  }
}

// Only owner RPCs reach this code. Raw session IDs and titles are never file names.
// One short lock serializes writers across multiple local dsh processes.
import {promises as disk} from 'node:fs';
import {win32 as paths} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const configBase = 'D:\\GitBrain';
const fallback = paths.join(configBase,'Notes');
const maxBytes = 12*1024*1024;
const sha = value => createHash('sha256').update(value).digest('hex');
const nameFor = (type,key='') => 'gitbrain-'+type+'-'+sha(type+'/'+key)+'.gb';
const marker = nameFor('directory');
const configName = nameFor('settings');
const archiveName = id => 'gitbrain-archive-'+id+'.gb';
const bad = code => {throw Object.assign(new Error(),{noteError:code})};
const isHex = x => typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
const same = (a,b) => a.toLowerCase()===b.toLowerCase();
function legalPath(input) {
  if (process.platform!=='win32' || typeof input!=='string' || input.length>215 ||
      !/^[a-bd-z]:[\\/]/i.test(input)) bad('path');
  const clean = input.replaceAll('/','\\').replace(/\\$/,'');
  const parts = clean.slice(3).split('\\');
  if (!parts.length || parts.some(x=>!x || /[<>:"|?*\x00-\x1f]|[. ]$/.test(x) ||
      /^(con(in\$|out\$)?|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|$)/i.test(x))) bad('path');
  return clean[0].toUpperCase()+clean.slice(1);
}
async function statOrNull(file) {
  try {return await disk.lstat(file)}
  catch (e) {if(e.code==='ENOENT')return null; throw e}
}
const fixedDrives=new Map();
async function checkDrive(root) {
  // DriveInfo distinguishes mapped network drives from fixed local volumes.
  // Only the single validated drive letter is interpolated, never the user path.
  const volume = (await disk.stat(root)).dev;
  if (volume===(await disk.stat('C:\\')).dev || !same(await disk.realpath(root),root))bad('path');
  if (fixedDrives.has(root) && fixedDrives.get(root)===volume)return;
  const shell = paths.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const {stdout} = await promisify(execFile)(shell,['-NoLogo','-NoProfile','-NonInteractive','-Command',
    "[int][IO.DriveInfo]::new('"+root[0]+":').DriveType"],{windowsHide:true,timeout:6500});
  if (stdout.trim()!=='3')bad('path');
  fixedDrives.set(root,volume);
}
async function folder(target,create,drives) {
  const dir = legalPath(target);
  let part = dir.slice(0,3);
  if (!drives.has(part)) {await checkDrive(part);drives.add(part)}
  for (const segment of dir.slice(3).split('\\')) {
    part=paths.join(part,segment);
    let stat=await statOrNull(part);
    if(!stat) {
      if(!create)return false;
      await disk.mkdir(part);
      stat=await disk.lstat(part);
    }
    if(stat.isSymbolicLink() || !stat.isDirectory() || !same(await disk.realpath(part),part))bad('path');
  }
  return true;
}
async function regular(file) {
  const stat = await statOrNull(file);
  if (stat && (!stat.isFile() || stat.nlink!==1 || stat.isSymbolicLink() ||
      stat.size>maxBytes || !same(await disk.realpath(file),file)))bad('foreign');
  return stat;
}
async function loadEntry(base,name,headerOnly=false) {
  const file=paths.join(base,name);
  const stat=await regular(file);
  if (!stat)return null;
  const handle=await disk.open(file,'r');
  try {
    const actual=await handle.stat();
    if(actual.ino!==stat.ino || actual.dev!==stat.dev || actual.size!==stat.size || actual.nlink!==1)bad('foreign');
    const raw=Buffer.alloc(headerOnly ? Math.min(4096,stat.size) : stat.size);
    let offset=0;
    while(offset<raw.length) {
      const {bytesRead}=await handle.read(raw,offset,raw.length-offset,offset);
      if(!bytesRead)bad('foreign');
      offset+=bytesRead;
    }
    const end=raw.indexOf(10);
    if(end<0 || end>4095)bad('foreign');
    let header;
    try {header=JSON.parse(raw.toString('utf8',0,end))}catch{bad('foreign')}
    if(header?.format!=='gitbrain-canvas-v1' || header.name!==name || !isHex(header.digest) ||
       !Number.isSafeInteger(header.time) || typeof header.title!=='string' || !isHex(header.token))bad('foreign');
    if(headerOnly)return {header};
    const data=raw.toString('utf8',end+1);
    if(sha(data)!==header.digest)bad('foreign');
    return {header,data}
  } finally {await handle.close()}
}
async function publishFile(base,name,data,title='',before=null) {
  if(typeof data!=='string' || !data.isWellFormed())bad('noteInput');
  const token=sha(randomUUID());
  const header={format:'gitbrain-canvas-v1',name,token,digest:sha(data),title,time:Date.now()};
  const record=JSON.stringify(header)+'\n'+data;
  if(Buffer.byteLength(record)>maxBytes)bad('tooLarge');
  const tmp=paths.join(base,nameFor('pending',token)), file=paths.join(base,name);
  const h=await disk.open(tmp,'wx',0o600);
  try {
    try {await h.writeFile(record); await h.sync()} finally {await h.close()}
    if(before) {
      if((await loadEntry(base,name))?.header.token!==before.header.token)bad('conflict');
      await disk.rename(tmp,file);
    } else {
      // Install fully written data with create-only semantics.
      await disk.link(tmp,file);
    }
    return token;
  } finally {await disk.unlink(tmp).catch(()=>{})}
}
async function activeFolder(drives) {
  const config=await folder(configBase,false,drives) ? await loadEntry(configBase,configName) : null;
  const path=config ? legalPath(config.data) : fallback;
  if(same(path,configBase))bad('path');
  return {path,key:sha(path+'/'+(config?.header.token||'default')),config}
}
async function checkWorkspace(path,create,drives) {
  if(same(path,configBase))bad('path');
  if(!await folder(path,create,drives))return false;
  const owned=await loadEntry(path,marker);
  if(owned?.data==='notes')return true;
  if(owned || (await disk.readdir(path)).length)bad('occupied');
  if(!create)return false;
  await publishFile(path,marker,'notes');
  return true;
}
async function notesOperation(req,drives) {
  const {path,key,config}=await activeFolder(drives);
  const {op}=req;
  if(op==='workspace')return {path,key};
  if(req.key!==key)bad('workspaceChanged');
  if(op==='configure') {
    const next=legalPath(req.path);
    await checkWorkspace(next,true,drives);
    if(same(path,next))return {path,key};
    const token=await publishFile(configBase,configName,next,'',config);
    return {path:next,key:sha(next+'/'+token)};
  }
  const exists=await checkWorkspace(path,op==='save'||op==='archive',drives);
  if(op==='read'||op==='save') {
    if(typeof req.sessionId!=='string'||!req.sessionId.trim()||req.sessionId.length>1024)bad('noteInput');
    const name=nameFor('recent',req.sessionId);
    const entry=exists ? await loadEntry(path,name) : null;
    const tag=token=>sha(key+'/'+name+'/'+(token||'empty'));
    const etag=tag(entry?.header.token);
    if(op==='read')return {data:entry?.data??null,etag};
    if(req.etag!==etag)bad('conflict');
    return {etag:tag(await publishFile(path,name,req.data,'',entry))};
  }
  if(op==='archive') {
    if(typeof req.title!=='string'|| !req.title.trim() || req.title.length>200)bad('noteInput');
    const id=sha(randomUUID());
    await publishFile(path,archiveName(id),req.data,req.title.trim());
    return {id};
  }
  if(op==='list') {
    const items=[];
    if(exists) for(const name of await disk.readdir(path)) {
      const id=/^gitbrain-archive-([0-9a-f]{64})\.gb$/.exec(name)?.[1];
      if(!id)continue;
      const record=await loadEntry(path,name,true);
      if(record)items.push({id,title:record.header.title,time:record.header.time});
    }
    return {items:items.sort((a,b)=>b.time-a.time)};
  }
  if(op==='open'&&isHex(req.id)) {
    const archive=exists && await loadEntry(path,archiveName(req.id));
    if(!archive)bad('missing');
    return {data:archive.data}
  }
  bad('noteInput')
}
let lastNotesCall=Promise.resolve();
function notes(request,signal) {
  const operation=lastNotesCall.then(async()=>{
    if(signal.aborted)return {error:'aborted'};
    if(!request||!['workspace','configure','save','archive','read','list','open'].includes(request.op))bad('noteInput');
    if(request.op==='configure')legalPath(request.path);
    const drives=new Set();
    if(!['save','archive','configure'].includes(request.op))return notesOperation(request,drives);
    await folder(configBase,true,drives);
    const lock=paths.join(configBase,nameFor('lock'));
    const gate=await disk.open(lock,'wx',0o600);
    try {return await notesOperation(request,drives)}
    finally {await gate.close();await disk.unlink(lock)}
  }).catch(error=>({error:error?.noteError || (error?.code==='EEXIST'?'locked':'disk')}));
  lastNotesCall=operation;
  return operation;
}
