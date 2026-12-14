// These hooks run in the editor's lexical scope, sharing its one version log,
// proposal and material selection. The host owns navigation and sending.
// The dsh profile supplies an owner-only disk workspace. A conflict must not
// trigger a silent overwrite. Backups stay available even without the host.
let storeTimer,storeFailed='',storeDirty=false,storeLoaded=false,queuedCapture=null;
let folder='',etag='',saving=null;
host.restore=()=>null;
function checkedDatabase(text){
  const saved=JSON.parse(text);
  if(!saved.logged||!Array.isArray(saved.docs)||!saved.docs.every(doc=>{
    const last=doc.versions.at(-1);
    return safeDoc({...doc,blocks:last.blocks,title:last.title})&&
      Array.isArray(doc.blocks)&&doc.blocks.every(b=>typeof b.t==='string')&&
      (!doc.proposal||typeof doc.proposal.text==='string'&&Array.isArray(doc.proposal.items))
  }))throw Error('笔记格式不完整，未覆盖原件。');
  return saved
}
function failedStore(error){
  storeFailed=error.message||'笔记未保存。';
  if(!controller.signal.aborted)toast(storeFailed,'settings','保存与恢复')
}
host.readStore=async()=>{
  storeLoaded=false;
  $('app').inert=true;$('app').style.visibility='hidden';
  try{
    folder=(await host.bridge.workspace()).path;
    const saved=await host.bridge.read(host.sessionId);
    if(controller.signal.aborted)return;
    clearTimeout(saveTimer);clearTimeout(storeTimer);clearTimeout(task?.timer);task=null;
    db=saved.data?checkedDatabase(saved.data):initial();
    if(!saved.data)host.start(db);
    etag=saved.etag;storeFailed='';storeDirty=false;
    u=fresh(current());cache={};render(true);
  }catch(error){failedStore(error)}
  finally{
    if(!controller.signal.aborted){
      storeLoaded=true;
      $('app').inert=false;$('app').style.visibility='';
      const item=queuedCapture;queuedCapture=null;
      if(item)host.receive(item)
    }
  }
};
host.flush=async()=>{
  clearTimeout(storeTimer);
  if(saving)return saving;
  if(!storeDirty||!storeLoaded||storeFailed)return;
  saving=(async()=>{
    try{
      while(storeDirty){
        storeDirty=false;
        const result=await host.bridge.save(host.sessionId,JSON.stringify(db),etag);
        etag=result.etag;
      }
    }catch(error){storeDirty=true;failedStore(error)}
    finally{saving=null}
  })();
  return saving
};
host.save=()=>{
  if(!db.logged||!storeLoaded)return;
  storeDirty=true;clearTimeout(storeTimer);
  if(!storeFailed)storeTimer=setTimeout(host.flush,240)
};
async function writeBackup(name,text){
  if(!window.showSaveFilePicker)return toast('当前环境无法选择文件，请在工作区保留副本');
  try{
    const target=await window.showSaveFilePicker({suggestedName:name.replace(/[\\/:*?"<>|]/g,'_')});
    const stream=await target.createWritable();
    await stream.write(text);await stream.close();
    if(!controller.signal.aborted)toast('备份已保存')
  }catch(error){if(error.name!=='AbortError')toast('未保存备份，请选择可写的非系统盘目录')}
}
function provenance(v,full=false){
  const r=v.record,items=r.items||[];
  const rows=items.map((it,i)=>{
    const label=it.manual?'我的摘写':it.nid?it.title:it.title.includes('本人指定')?'dsh 草稿':it.original?'改写的摘句':it.messageId?'对话原文':it.title;
    const view=it.nid?btn('answerOf:'+v.n+':'+i,'看回答','corner-up-left','light'):host.original(it);
    return '<section class="gb-proofline"><div class="gb-line"><b>'+E(label)+'</b><div class="grow"></div>'+view+'</div>'+
      '<p>'+E(it.text)+'</p>'+(it.condition?note(E(it.condition)):'')+'</section>'
  }).join('');
  if(!full)return '<div class="gb-trace">'+rows+(r.before?'<details><summary>修改前</summary><p>'+E(r.before)+'</p></details>':'')+'</div>';
  return '<div class="gb-trace">'+rows+
    (r.hand?'<details><summary>对照修改前的草稿</summary><p>'+E(r.generated||'空白')+'</p></details>':'')+
    (r.before?'<details><summary>被替换的原文</summary><p>'+E(r.before)+'</p></details>':'')+
    '<div class="gb-line">'+btn('version:'+v.n,'查看 v'+v.n,'history','light')+'<div class="grow"></div>'+
    btn('source:'+v.n,'收起','chevron-up','light')+'</div></div>'
}
function storedVersion(d,n){
  const v=d.versions.find(x=>x.n===n)||version(d);
  const items=v.record.items||[];
  const trail='<div class="gb-history">'+d.versions.slice().reverse().map(x=>
    btn('version:'+x.n,'v'+x.n,'',x.n===v.n?'active':'light')).join('')+'</div>';
  modal('历史版本',trail+
    note(E(v.label)+'　'+fmt(v.time,true))+'<h3>'+E(v.title)+'</h3>'+
    '<p class="gb-reading">'+E(words(v.blocks))+'</p>'+
    (items.length?'<details><summary>查看 '+items.length+' 条来源</summary>'+provenance(v,true)+'</details>':''),
    btn('compare:'+v.n,'比较版本','columns-2','light','',d.versions.length<2)+
    '<div class="grow"></div>'+(v.n!==version(d).n?btn('restore:'+v.n,'恢复此版','history','outline','',!!d.proposal?.waiting):'')+
    btn('close','完成','','primary'),'versions','big')
}
function inputChoices(d){
  modal('整理所选内容',
    '<div class="menulist">'+btn('gbAsk','带着原句继续追问','corner-up-left')+
    (checked().length===2?btn('mutex','两句话的条件不一致','split'):'')+
    btn('gbPlace','选择写入位置','notebook-pen')+'</div>')
}
function reviseTarget(p){
  const b=block(p.bid);
  if(p.after)return '<div class="gb-before"><span>接在这段后面</span><p>'+E(cut(b.t,100))+'</p></div>';
  if(!p.before)return '';
  return '<div class="gb-before"><span>原句</span><p>'+E(cut(b.t.slice(0,p.from).slice(-32),32))+
    '<del>'+E(p.before)+'</del>'+E(cut(b.t.slice(p.from+p.before.length),32))+'</p></div>'
}
function readingText(d,p){
  return d.blocks.map(b=>b.id!==p.bid?b.t:p.after?b.t+'\n\n'+p.text:
    b.t.slice(0,p.from)+p.text+b.t.slice(p.from+p.before.length)).join('\n\n')
}
function reorder(from,to){
  if(current().proposal||from===to||!Number.isInteger(from)||!Number.isInteger(to))return;
  if(!current().tray[from]||!current().tray[to])return;
  moveTray(from,to);
  q('[data-do="gbPick:'+to+'"]')?.focus()
}

function copyForArchive(d){
  const doc=clone(d);
  delete doc.sentQuestions;delete doc.request;delete doc.alt;doc.proposal=null;
  for(const n of doc.nodes){
    n.draft='';
    for(const a of n.answers){delete a.input;delete a.omit}
  }
  return doc
}
async function localBooks(){
  modal('本机副本',note('正在打开工作区…'));
  const panel=$('dialog').querySelector('.mbody');
  try{
    const items=await host.bridge.list();
    if(!panel.isConnected||!$('dialog').open)return;
    modal('本机副本',note('打开后可在当前对话继续写，原副本不变。')+
      (items.length?items.map(({title,time,id})=>
        '<div class="gb-line">'+btn('gbLoad:'+id,E(cut(title,18)),'notebook-tabs','link')+
        '<div class="grow"></div><small>'+fmt(time)+'</small>'+ib('gbRemove:'+id,'trash-2','删除这份副本')+'</div>'
      ).join(''):note('还没有在本机保留的副本。')))
  }catch(error){toast(error.message)}
}
async function loadLocal(id){
  try{
    const doc=JSON.parse((await host.bridge.open(id)).data);
    if(!safeDoc(doc))throw Error('这份副本已经不可用。');
    if(controller.signal.aborted||!storeLoaded||!$('dialog').open)return;
    if(current()&&!sync())return;
    doc.id=uid();doc.trash=0;doc.example=false;doc.proposal=null;
    db.docs.unshift(doc);db.intro=false;switchTo(doc)
  }catch(error){toast(error.message)}
}
async function saveLocal(d){
  try{
    const doc=copyForArchive(d);if(!safeDoc(doc))throw Error('请先检查笔记是否完整。');
    await host.bridge.archive(doc.title,JSON.stringify(doc));
    if(controller.signal.aborted)return;
    closeDialog();toast('副本已保存在本机','gbLocal','查看')
  }catch(error){toast(error.message,'gbBackup','另存备份')}
}
function storagePanel(){
  host.flush();
  modal('保存与恢复',
    note(storeFailed?E(storeFailed)+' 当前修改未保存，切换前请另存备份。':storeDirty||saving?'正在保存…':'笔记按对话自动保存。')+
    '<div class="menulist">'+btn('gbFolder','工作区目录','folder')+
    note(E(folder||'尚未连接工作区'))+
    (current()?btn('gbBackup','备份这篇笔记','download'):'')+
    btn('gbLocal','打开本机副本','hard-drive')+btn('upload','从备份恢复','upload')+btn('gbForget','清除这个对话的笔记','trash-2','danger')+'</div>')
}
async function switchFolder(){
  const path=$('gbFolderPath').value.trim();
  if(!path)return toast('请输入完整目录路径。');
  await host.flush();
  if(controller.signal.aborted||!$('dialog').open)return;
  if(storeDirty&&storeFailed&&!$('gbProceed')?.checked)return toast('尚有未保存修改，请先备份并确认。');
  $('dialog').inert=true;
  try{
    await host.bridge.configure(path);
    if(controller.signal.aborted)return;
    closeDialog();await host.readStore();
    if(!storeFailed)toast('已打开工作区')
  }catch(error){toast(error.message)}
  finally{if(!controller.signal.aborted)$('dialog').inert=false}
}
async function clearBooks(){
  await host.flush();
  if(controller.signal.aborted||!$('dialog').open)return;
  if(storeFailed)return toast(storeFailed);
  const next=initial();host.start(next);
  $('dialog').inert=true;
  try{
    const res=await host.bridge.save(host.sessionId,JSON.stringify(next),etag);
    if(controller.signal.aborted)return;
    etag=res.etag;clearTimeout(saveTimer);clearTimeout(task?.timer);task=null;
    db=next;cache={};switchTo(current())
  }catch(error){failedStore(error)}
  finally{if(!controller.signal.aborted)$('dialog').inert=false}
}
function noteMenu(d){
  cache.item=d.id;
  modal(d.title,'<div class="menulist">'+btn('rename:'+d.id,'重命名','pencil')+
    (host.frame?btn('gbPair',host.mode==='pair'?'展开笔记':'与对话并排','columns-2'):'')+
    btn('gbPaste','粘贴原句','quote')+btn('version:0','历史版本','history')+btn('gbStory','试试更新笔记','book-open')+
    (d.nodes.length?btn('graph','问题路径','git-branch'):'')+
    (d.tray.length&&!d.proposal?btn('gbOrganize','整理摘句','quote'):'')+
    btn('export','分享正文','corner-up-left')+
    btn('gbCopyNote','复制正文','copy')+
    btn('duplicate:'+d.id,'创建副本','file-plus-2')+
    btn('gbStore','在本机保留副本','hard-drive')+btn('settings','保存与恢复','hard-drive')+
    btn('delete:'+d.id,'移入回收站','trash-2','danger')+'</div>')
}
function askForPlace(d){
  const b=targetBlock(d);
  const pos=d.blocks.map((z,i)=>'<option value="'+z.id+'" '+(z.id===b.id?'selected':'')+'>'+
    (i+1)+'　'+E(cut(z.t||'空白段落',28))+'</option>').join('');
  const mode=currentRange(d,b);
  modal('写到哪里？','<label>位置<select id="gbBlock">'+pos+'</select></label>'+
    '<label class="gb-choice"><input name="how" type="radio" value="all" '+(mode==='all'?'checked':'')+'>替换这段</label>'+
    '<label class="gb-choice"><input name="how" type="radio" value="end" '+(mode==='end'?'checked':'')+'>写在这段后面</label>',
    btn('close','取消')+btn('gbSetPlace','确定','','primary'))
}
function currentRange(d,b){
  return !b.t.trim()?'all':u.placement||(d.example?'all':'end')
}

function braid(d,review){
  const selected=checked(),b=targetBlock(d),p=d.proposal;
  const items=review?p.items:d.tray;
  const head=review?(p.before?'修改这段笔记':'写下这一段'):'选几句写进笔记';
  const cards=items.map((it,i)=>{
    const idx=d.tray.findIndex(row=>row.id===it.id);
    const on=review||it.on;
    const title=(it.title.includes('本人指定')?'dsh 草稿':it.nid?it.title:it.messageId?'对话原文':it.title.startsWith('手动')?'手动摘录':'选自对话')+(it.original?'（已改写）':'');
    const action=review?'gbInspect:'+i:'gbPick:'+i;
    const check=review?icon('chevron-right',15):on?icon('check',15):'';
    return '<div class="gb-quote '+(on?'on':'')+'" data-index="'+i+'" draggable="'+!review+'">'+
      '<button class="gb-choose" data-do="'+action+'" '+(review?'':'aria-pressed="'+!!it.on+'"')+'>'+
        '<span class="gb-source-label"><span>'+(i+1)+'</span>'+E(title)+'<i>'+check+'</i></span>'+
        '<span class="gb-sentence">'+E(cut(it.text,152))+'</span></button>'+
      (review?'':'<div class="gb-options">'+btn('gbSource:'+idx,'查看原文','book-open','light')+
        ib('editMat:'+idx,'ellipsis','整理这条摘句','light')+'</div>')+'</div>'
  }).join('');
  const controls=review?btn('peek',u.peek?'继续编辑':'预览整篇',u.peek?'pen-line':'eye','light'):(d.nodes.length?btn('showBoth','查看问答','messages-square','light'):btn('gbPaste','粘贴原句','plus','light'));
  const submit=selected.length===1?'用这句起草':'合成一段';
  const intro=selected.length&&selected.length<4?'<div class="gb-summary">'+
    selected.map((it,i)=>'<span>'+E(cut(it.text,24))+'</span>').join(icon('plus',12))+'</div>':'';
  const count=selected.length?'<span class="gb-count">'+selected.length+' 句</span>':'';
  const originally=b?.t?.trim()||'';
  const bottom=review?proposal(p):
    '<div class="gb-destination">'+
    '<div class="gb-line">'+btn('gbRead',E(d.title),'notebook-pen','gb-name','打开笔记')+count+'<div class="grow"></div>'+
    (originally||d.blocks.length>1?btn('gbPlace',currentRange(d,b)==='all'?'替换这段':'在这段后面写','chevron-down','light'):'')+'</div>'+
    (originally?'<p class="gb-old">'+E(cut(originally,165))+'</p>':intro)+
    '<div class="gb-actions">'+
    (selected.length?btn('gbAsk','追问','corner-up-left','light')+ib('gbChoices','ellipsis','更多整理方式','light'):'')+
    '<div class="grow"></div>'+
    (selected.length&&!d.example&&!d.request?btn('gbCommission','请 dsh 起草','sparkles','outline','',d.lock):'')+
    (d.lock?btn('mutex','处理分歧','split','primary'):btn('gbStitch:'+b.id,selected.length?submit:'先选一句','git-merge','primary','',!selected.length))+'</div></div>';
  return '<div id="sheet"><section class="gb-loom '+(review?'inReview':'')+'">'+
    '<div class="gb-line gb-where">'+btn(review?'later':'gbRead',E(d.title),'chevron-left','light')+
    (d.example?'<span class="gb-demo">示例</span>':'')+'<div class="grow"></div>'+
    (d.example&&!review?btn('gbLive','整理我的对话','arrow-right','light'):ib('menu','ellipsis','笔记选项','light'))+'</div>'+
    '<div class="gb-line gb-title"><h2>'+head+'</h2><div class="grow"></div>'+controls+'</div>'+
    (d.request&&!review?'<div class="gb-request">收到回答后，点它下方的「摘到笔记」。'+btn('gbCancelRequest','取消合写','','light')+'</div>':'')+
    (cards&&!(review&&u.peek)?'<div class="gb-cards">'+cards+'</div><div class="gb-river"><svg aria-hidden="true"></svg></div>':'')+
    bottom+'</section></div>'
}
function flowLines(){
  const canvas=q('.gb-river svg');
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
  if(!w||!h)return;
  const cards=all('.gb-quote'),multirow=cards.at(-1)?.offsetTop!==cards[0]?.offsetTop;
  if(multirow){
    const selected=cards.filter(c=>c.classList.contains('on')).length;
    canvas.innerHTML='<g class="'+(selected?'strong':'')+'"><path d="M'+w/2+' 0v'+h+'"/><circle cx="'+w/2+'" cy="'+(h-2)+'" r="2.5"/></g>';
    return
  }
  canvas.innerHTML=cards.map((el,i)=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width/2-rect.left;
    const enabled=el.classList.contains('on');
    return '<g class="'+(enabled?'strong':'')+'"><path d="M'+x+' 0 C'+x+' '+h*.56+' '+w/2+' '+h*.34+' '+w/2+' '+h+'"/>'+
      '<circle cx="'+x+'" cy="1" r="3"/><circle cx="'+w/2+'" cy="'+(h-1)+'" r="3"/></g>'
  }).join('')
}

host.start=data=>{
  const example=data.docs[0];
  for(const d of data.docs)d.example=true;
  example.tray=example.nodes.slice(1).map(n=>({
    id:uid(),text:getA(n).extract,nid:n.id,aid:getA(n).id,title:n.title,range:'',condition:'',on:false
  }));
  {
    data.intro=host.frame?.blank!==false;
    const book=createDoc('会话笔记','');
    data.docs.unshift(book);data.open=book.id
  }
};
host.refreshNav=()=>{
  if(!host.frame)return;
  if(host.mode==='off'||!db.logged){
    if(navigation?.sessionId===host.sessionId)publish(null);
    return
  }
  if(frames.get(host.sessionId)!==host.frame)return;
  const docs=db.docs.filter(d=>!d.trash&&(d.id===db.open||!d.example||d.proposal)).map(d=>({
    id:d.id,title:d.title,pending:!!d.proposal,active:d.id===db.open
  }));
  const demo=db.docs.find(d=>!d.trash&&d.example&&d.kind==='attention');
  if(demo&&!docs.some(d=>d.id===demo.id))docs.push({id:demo.id,title:demo.title});
  publish({sessionId:host.sessionId,docs})
};
function targetBlock(d){
  return block(d.proposal?.bid)||block(u.dropTarget)||block(u.sel?.bid)||d.blocks[0]
}
// A single quote can go straight into a note. Multiple sources stay opt-in.
function startCapture(d,item){
  if(!sync())return;
  focusBody();u.read=true;u.organize=false;u.trace=null;
  const raw=item.text.trim();
  const parts=raw.split(/(?<=[。！？!?])|\n+/u).map(s=>s.trim()).filter(Boolean);
  const long=len(raw)>180;
  const target=d.blocks.filter(z=>z.t.trim()).at(-1)||d.blocks[0];
  u.capture={...item,doc:d.id,base:version(d).n,target:target.id,before:target.t,
    original:long?'':raw,value:long?'':raw,parts:long?parts:[],long,replace:false};
  u.story=false;
  if(host.mode==='off')switchLayout(true);
  render(true);
  if(!raw)$('gbQuote')?.focus({preventScroll:true})
}
function captureView(d,t){
  const pick=t.long&&!t.original&&!t.manual;
  const existing=d.blocks.some(row=>row.t.trim());
  const label=t.replace?'保存修改':'保存到笔记';
  const selector=pick?'<div class="gb-parts">'+t.parts.slice(0,t.limit||12).map((text,i)=>
    '<button data-do="gbPart:'+i+'">'+E(cut(text,158))+icon('plus',15)+'</button>').join('')+
    (t.parts.length>(t.limit||12)?btn('gbMoreParts','查看更多','chevron-down','light'):'')+'</div>':'';
  return '<section class="gb-capture '+(t.replace?'replacing':'')+'"><div class="gb-line"><strong>'+
    (pick?'想留下哪一句？':t.replace?'更新笔记':'摘到笔记')+'</strong><div class="grow"></div>'+
    ib('gbCancel','x','取消本次摘录','light')+'</div>'+
    (pick?selector+btn('gbManual','自己摘写','pen-line','light'):
      ((existing&&!d.proposal)?'<div class="gb-kind">'+btn('gbAdd','另记一条','','', '',false)+
        btn('gbReplace','更新已有内容','','','',false)+'</div>':'')+
      (t.replace?'<div class="gb-was">'+(d.blocks.length>1?'<label>替换<select id="gbSelect">'+d.blocks.map((b,i)=>'<option value="'+b.id+'" '+(t.target===b.id?'selected':'')+'>'+(i+1)+'　'+E(cut(b.t||'空白段落',36))+'</option>').join('')+'</select></label>':'<span>原文</span>')+'<del>'+E(t.before)+'</del></div>':'')+
      '<textarea id="gbQuote" aria-label="要记下的内容" placeholder="粘贴或写下要记住的话" rows="3">'+E(t.value)+'</textarea>'+
      '<div class="gb-actions">'+(t.long?btn('gbResetPart','重选原句','chevron-left','light'):'')+
      (!d.proposal&&!t.replace&&t.original?btn('gbCollect','收藏原句','bookmark','light','先收进摘句，稍后可以一起整理'):'')+
      '<div class="grow"></div>'+
      (d.proposal?btn('gbCollect','留在摘句中','bookmark','primary','另一次修改还没完成，先保存摘句',!t.value.trim()):
        btn('gbSave',label,'check','primary','',!t.value.trim()||t.replace&&t.value===t.before)))+
      (pick?'':'</div>')+'</section>'
}
function commitCapture(collect){
  const d=current(),t=u.capture;
  if(!t||d.id!==t.doc)return;
  const text=t.value.trim();
  if(!text||len(text)>50000)return toast('请留下 1 到 50,000 个字');
  const source=collect&&d.proposal?text:t.original||text;
  const s={id:uid(),aid:uid(),messageId:t.messageId,nid:'',text:source,title:t.manual?'我的摘写':t.source,manual:!!t.manual,original:collect&&d.proposal&&t.original&&t.original!==text?t.original:undefined,
    on:false,condition:'',range:''};
  const prev=d.tray.find(it=>it.text===source&&it.messageId===s.messageId);
  if(collect){
    if(!prev){s.collected=true;d.tray.push(s);if(!d.proposal)d.rev++}
    u.capture=null;u.read=true;persist();render(true);
    return d.proposal?toast('已保留摘句，完成当前修改后可以整理'):toast(prev?'已经收藏过了':'已收藏原句','gbOrganize','整理摘句')
  }
  const target=block(t.target);
  if(d.proposal||version(d).n!==t.base||!target||target.t!==t.before||dirty(d))return toast('笔记已经变了，先复制你的修改。','gbCopyCapture','复制');
  const after=!t.replace&&!!target.t.trim();
  const p={id:uid(),n:t.base,bid:target.id,from:0,before:after?'':target.t,after,items:[prev||s],
    text,generated:source,rev:d.rev,stale:''};
  const issue=reason(p,d);if(issue)return toast(issue);
  if(!prev)d.tray.push(s);
  d.proposal=p;
  u.capture=null;u.read=true;u.recent=t.base+1;
  confirmPatch()
}
function undoOne(){
  const d=current(),v=version(d),old=d.versions.at(-2);
  if(!old||v.n!==u.recent||dirty(d)||d.proposal)return toast('笔记已经变了，请从历史版本恢复');
  d.blocks=clone(old.blocks);d.links=clone(old.links);d.title=old.title;
  u.recent=null;u.trace=null;u.dropTarget=null;u.sel=null;
  append(d,'撤销修改',{restored:old.n,force:true});render(true);toast('已撤销')
}
function insertWarning(){
  const t=u.transport;
  if(!t||t.type==='clip')return;
  modal('放进 dsh 输入框？',note('不会自动发送。发送后，dsh 可能把文字当作任务执行。如果只想留下笔记，可以直接取消。')+
    box(E(outgoing(t)),'pre'),btn('close','取消')+btn('gbInsert','只放入草稿','corner-up-left','primary'))
}

function primaryNote(){
  const d=current();
  if(d&&!d.example)return d;
  let real=db.docs.find(doc=>!doc.example&&!doc.trash);
  if(!real){real=createDoc('会话笔记','');db.docs.unshift(real)}
  switchTo(real);
  return real
}
function switchLayout(pair){
  host.setMode(pair?'pair':'paper');
  if(!host.frame&&pair&&api.sidebarRight.isFullscreen?.())api.sidebarRight.exitFullscreen?.()
}
function focusBody(){closeFly();closeDialog();u.panel='';u.left=false;u.graph=false}
function readyFor(text){
  focusBody();u.transport=text;
  render(true);$('hostDraft')?.focus({preventScroll:true})
}
function question(value,question=''){
  readyFor({type:'ask',value:question||'请帮我解释这段话，指出其中需要补充的条件。',context:value,include:true})
}
host.receive=item=>{
  if(!$('app')||!db.logged)return;
  if(u.transport&&u.transport.type!=='draft'&&u.transport.value.trim())return toast('请先处理当前输入，文字仍保留在这里');
  if($('dialog').open)return toast('请先处理当前窗口');
  if(u.capture&&u.capture.value.trim())return toast('请先保存或取消这次摘录');
  db.intro=false;
  const d=primaryNote();
  if(!d.request||!item.text)return startCapture(d,item);
  readyFor({type:'clip',value:item.text,original:item.text,source:item.source,messageId:item.messageId,doc:d.id})
};
host.handoff=()=>{
  if(!sync())return;
  const d=current(),v=version(d);
  if(!words(v.blocks).trim())return toast('先写下要带回会话的正文');
  readyFor({type:'draft',doc:d.id,n:v.n,value:words(v.blocks),title:v.title,full:true,
    needs:!!(d.proposal||pending(d).length)})
};
function outgoing(t){
  return t.type==='draft'?(t.full?t.title+'\n\n':'')+t.value:
    (t.type==='ask'&&t.include?t.context+'\n\n':'')+t.value
}
function commission(d){
  if(!sync()||!checked().length||d.proposal||d.lock)return;
  const b=targetBlock(d),items=clone(checked());
  readyFor({type:'ask',title:'请 dsh 起草',include:true,
    value:'仅用上面这些材料写成一段连贯的学习笔记。保留各自的适用条件，不确定处明确标注，只输出候选段落。',
    context:items.map((it,i)=>'['+(i+1)+'] '+(it.condition?it.condition+'，':'')+it.text).join('\n'),
    request:{items,bid:b.id,after:currentRange(d,b)==='end',n:version(d).n,doc:d.id,base:b.t,rev:d.rev}})
}
function applyReply(){
  const d=current(),r=d.request,t=u.transport;
  if(!r||t?.type!=='clip'||d.proposal)return;
  if(!t.value.trim()||len(t.value)>50000)return toast('请检查回答是否为空或过长');
  if(r.doc!==d.id||version(d).n!==r.n||d.rev!==r.rev||dirty(d)||block(r.bid)?.t!==r.base){
    return toast('原段或摘句已变，请先放入候选重新选择')
  }
  const reply={id:uid(),aid:uid(),title:t.source+' · 本人指定的合写结果',text:t.value,condition:'',messageId:t.messageId};
  if(t.value!==t.original&&t.original&&len(t.original)<=50000)reply.original=t.original;
  const items=[...r.items,reply];
  u.transport=null;u.dropTarget=r.bid;delete d.request;
  u.read=false;beginProposal({bid:r.bid,before:r.after?'':r.base,from:0,text:t.value,generated:t.original||t.value,items,multi:true,after:r.after})
}
function sendToComposer(){
  const t=u.transport,d=current();
  if(!t||t.busy)return;
  if(t.type==='draft'&&(t.doc!==d.id||version(d).n!==t.n||dirty(d)))return host.handoff();
  if(t.type==='draft'&&t.needs&&!t.checked)return toast('请核对未写入的内容');
  if(t.request&&!t.include)return toast('合写需要附上所选摘句');
  if(!t.value.trim())return toast('不能插入空白文字');
  const text=outgoing(t);
  t.busy=true;switchLayout(true);
  if(!host.append(text)){t.busy=false;return toast('输入框暂不可用，文字已保留','gbCopy','复制')}
  if(t.type==='ask'){
    if(t.request)d.request=t.request;
    d.sentQuestions=d.sentQuestions||[];
    d.sentQuestions.push({title:t.value,context:t.include?t.context:'',time:Date.now()})
  }
  u.transport=null;u.receipt=t.type==='ask'?'问题':'正文';persist();render(true);
  toast('已放入草稿')
}
function clip(){
  const t=u.transport,d=current();
  if(!t||t.type!=='clip'||t.doc!==d.id)return;
  const el=$('hostDraft'),part=el.value.slice(el.selectionStart,el.selectionEnd);
  const text=(part||el.value).trim();
  if(!text||len(text)>50000)return toast('每条摘句须在 1 至 50,000 字之间');
  const changed=!!t.original&&t.original!==el.value;
  const title=t.source+(changed?' · 已手改':part?' · 片段':'');
  if(d.tray.some(r=>r.text===text&&r.title===title&&r.messageId===t.messageId))return toast('这一句已经摘过了');
  const keepOriginal=changed&&t.original.length<=50000?t.original:undefined;
  d.tray.push({id:uid(),aid:uid(),nid:'',text,title,original:keepOriginal,messageId:t.messageId,condition:'',on:false});
  u.transport=null;u.read=false;u.organize=true;u.tray=true;u.receipt='';u.dropTarget=targetBlock(d).id;u.hideTools=true;
  persist();render(true);q('.gb-quote:last-child')?.scrollIntoView({block:'nearest'})
}
host.original=t=>(t.original?'<details><summary>查看手改前原文</summary><p>'+E(t.original)+'</p></details>':'')+
  (t.messageId?btn('gbLocate:'+encodeURIComponent(t.messageId),'回到原答','corner-up-left','link'):'');
host.byline=v=>{
  const isOpen=u.trace===v.n;
  const action=btn('source:'+v.n,isOpen?'收起出处':v.record.items?.length===1?'查看出处':v.record.items?.length?v.record.items.length+' 条出处':'修改记录','quote','source');
  return '<div class="gb-byline">'+action.replace('<button','<button aria-expanded="'+isOpen+'"')+(u.recent===v.n&&v.n===version(current()).n?btn('gbUndo','撤销','undo-2','light'):'')+(isOpen?provenance(v):'')+'</div>'
};
host.beforeCommit=(p,b)=>{
  u.read=true;u.organize=false;u.recent=version(current()).n+1;
  u.receipt='';u.dropTarget=b.id;u.last=null;
  current().tray.forEach(it=>{it.on=false;if(p.items.some(x=>x.id===it.id))it.collected=false})
};
host.edited=t=>{
  u.receipt='';
  if(!checked().length&&!current().proposal)u.dropTarget=t.dataset.b;
  
  const proof=t.parentElement?.querySelector('.gb-byline');if(proof)proof.hidden=true;
  host.draw()
};
function compose(d){
  if(!sync()||!checked().length||d.lock)return;
  if(d.proposal)return act('plan:tray');
  const b=targetBlock(d),items=clone(checked());
  u.dropTarget=b.id;
  u.plan={kind:'tray',items,bid:b.id,n:version(d).n,range:currentRange(d,b),
    method:d.example?'auto':'join',rev:d.rev};
  make()
}
host.act=(k,v,w)=>{
  const d=current(),t=u.transport;
  if(u.capture&&['doc','new','menu','left','version','history','export','rename','settings','gbPaste'].includes(k)){
    toast('请先保存或取消这次摘录');return true
  }
  if(['doc','new','left','search'].includes(k))db.intro=false;
  switch(k){
  case 'gbCancel':u.capture=null;render(true);return true;
  case 'gbCopyCapture':copyText(u.capture.value);return true;
  case 'gbCollect':commitCapture(true);return true;
  case 'gbSave':commitCapture(false);return true;
  case 'gbUndo':undoOne();return true;
  case 'gbManual':u.capture.manual=true;render();$('gbQuote')?.focus();return true;
  case 'gbResetPart':u.capture.manual=false;u.capture.original='';u.capture.value='';render();return true;
  case 'gbMoreParts':u.capture.limit=(u.capture.limit||12)+12;render();return true;
  case 'gbPart':u.capture.original=u.capture.value=u.capture.parts[Number(v)];render();return true;
  case 'gbAdd':case 'gbReplace':{
    const c=u.capture;c.replace=k==='gbReplace';
    if(!c.replace){const b=d.blocks.filter(z=>z.t.trim()).at(-1)||d.blocks[0];c.target=b.id;c.before=b.t}
    render();return true
  }
  case 'gbStory':closeDialog();u.story=true;render(true);return true;
  case 'gbBegin':u.story=false;db.intro=false;u.read=true;persist();render(true);return true;
  case 'menu':noteMenu(d);return true;
  case 'gbChoices':inputChoices(d);return true;
  case 'source':if($('dialog').open){closeDialog();return true}
    u.trace=u.trace===Number(v)?null:Number(v);render();q('[data-do="source:'+v+'"]')?.focus({preventScroll:true});return true;
  case 'version':case 'history':storedVersion(d,Number(v));return true;
  case 'editMat':{
    const i=Number(v),it=d.tray[i];
    if(!it)return true;
    modal('整理摘句','<p class="gb-reading">'+E(it.text)+'</p><div class="menulist">'+
      btn('up:'+i,'前移','arrow-up','','',!i)+btn('down:'+i,'后移','arrow-down','','',i===d.tray.length-1)+
      btn('drop:'+i,'移除','x','danger')+'</div>');return true
  }
  case 'drop':{const i=Number(v);closeDialog();reviseTray(list=>list.splice(i,1));toast('摘句已移除','undoTray','撤销');return true}
  case 'up':case 'down':closeDialog();reorder(Number(v),Number(v)+(k==='up'?-1:1));return true;
  case 'gbCopyNote':closeDialog();if(sync())copyText(words(d.blocks));return true;
  case 'gbPlace':askForPlace(d);return true;
  case 'gbSetPlace':u.dropTarget=$('gbBlock').value;u.placement=q('input[name="how"]:checked').value;closeDialog();render();return true;
  case 'settings':storagePanel();return true;
  case 'gbFolder':
    modal('工作区目录',note('请选择 C 盘以外的空目录或已有笔记版工作区。切换后打开目标目录中的笔记，原目录不变。')+
      '<input id="gbFolderPath" aria-label="工作区路径" autofocus value="'+E(folder||'D:/GitBrain/Notebook')+'">'+
      (storeDirty&&storeFailed?'<label><input type="checkbox" id="gbProceed"> 已另存备份，放弃当前未保存的修改</label>':''),
      foot('gbSwitch','切换目录'));return true;
  case 'gbSwitch':switchFolder();return true;
  case 'gbStore':
    if(!sync())return true;
    modal('在这台设备上保留副本？',box(E(d.title))+note('副本包含已确认的正文、历史和原句。后续编辑不会更改副本。可在其他对话的「笔记 → 本机副本」中打开。'),
      foot('gbCommitLocal','保留副本'));return true;
  case 'gbCommitLocal':saveLocal(d);return true;
  case 'gbLocal':localBooks();return true;
  case 'gbLoad':loadLocal(v);return true;
  case 'gbRemove':modal('删除这份本机副本？',note('已在对话里打开的笔记会保留。'),foot('gbRemoveNow:'+v,'删除副本'));return true;
  case 'gbRemoveNow':
    host.bridge.remove(v).then(()=>{if(!controller.signal.aborted)localBooks()}).catch(e=>toast(e.message));return true;
  case 'gbBackup':if(!d)return true;pack();return true;
  case 'gbForget':
    modal('清除这个对话的所有笔记？',note('笔记、摘句、修改记录和回收站都会清除。dsh 的聊天记录会保留。'),
      btn('close','取消')+btn('gbClearNow','确认清除','trash-2','danger'));return true;
  case 'gbClearNow':clearBooks();return true;
  case 'gbCommission':commission(d);return true;
  case 'gbReply':applyReply();return true;
  case 'gbCancelRequest':delete d.request;persist();render();return true;
  case 'gbRead':closeDialog();u.read=true;u.organize=false;render(true);return true;
  case 'gbOrganize':closeDialog();u.graph=false;u.read=false;u.organize=true;render(true);return true;
  case 'gbInspect':{
    const it=d.proposal.items[Number(v)];
    if(it.nid&&nd(it.nid))see(it.nid,nd(it.nid).answers.findIndex(a=>a.id===it.aid));
    else modal('原文',box(E(it.text),'pre')+host.original(it));
    return true
  }
  case 'resume':u.read=false;break;
  case 'later':u.read=true;break;
  case 'reject':u.read=false;break;
  case 'gbMore':modal('编辑选项',btn('copyPatch','复制这段文字','copy')+btn('bind',d.proposal.bind?'已关联前提':'关联前提','link-2'));return true;
  case 'gbNav':if(innerWidth<1024){if(!u.capture)act('left')}else api.layout.toggleSidebar();return true;
  case 'gbPair':closeDialog();switchLayout(host.mode!=='pair');return true;
  case 'gbLive':db.intro=false;primaryNote();return true;
  case 'gbAsk':question(checked().map(x=>x.text).join('\n\n'),'请比较这些说法，哪些可以合并，哪些需要保留各自的条件？');return true;
  case 'gbReturn':u.transport=null;render(true);return true;
  case 'gbCopy':if(t)copyText(outgoing(t));return true;
  case 'gbAppend':insertWarning();return true;
  case 'gbInsert':closeDialog();sendToComposer();return true;
  case 'gbClip':clip();return true;
  case 'gbLocate':if(host.locate(decodeURIComponent(v)))closeDialog();else toast('原答当前未加载，保留摘句供核对');return true;
  case 'gbPaste':closeDialog();host.receive({text:'',source:'手动粘贴'});return true;
  case 'gbPick':{
    const it=d.tray[Number(v)];if(!it)return true;
    if(d.proposal&&u.proposalOpen)return true;
    const scroll=q('.gb-cards')?.scrollTop||0;
    reviseTray(()=>it.on=!it.on);q('.gb-cards')?.scrollTo(0,scroll);
    q('[data-do="gbPick:'+v+'"]')?.focus({preventScroll:true});return true
  }
  case 'gbStitch':if(!block(v))return true;u.dropTarget=v;compose(d);return true;
  case 'gbDiagram':u.seeGraph=!u.seeGraph;render();return true;
  case 'gbRequests':
    modal('追问记录',note('这些问题可能还没发出。')+
      d.sentQuestions.map((item,i)=>box(E(item.title)+(item.context?note(E(item.context)):'')+
        btn('gbRepeat:'+i,'基于此问','corner-up-left','link'))).join(''));return true;
  case 'gbRepeat':{const input=d.sentQuestions[Number(v)];question(input.context,input.title);return true}
  case 'gbSource':{
    const item=d.tray[Number(v)];
    if(item.nid)act('origin:'+v);
    else modal(item.title,box(E(item.text),'pre')+host.original(item),
      btn('gbFrom:'+v,'基于这句追问','corner-up-left','primary'));
    return true
  }
  case 'gbFrom':question(d.tray[Number(v)].text);return true;
  case 'fromOld':{const n=nd(v),a=n.answers[Number(w)];question([n.title,a.text,a.extra].filter(Boolean).join('\n'),'请再解释这一步。');return true}
  case 'hostFollow':{const n=nd(v),a=getA(n);question([n.title,a.text,a.extra].filter(Boolean).join('\n'),'请把这里的推理再展开一步。');return true}
  case 'askSel':case 'explain':question(u.sel.text,k==='askSel'?'这里还需要满足什么条件？':'请解释选中的内容，并给一个具体例子。');return true;
  case 'collectMore':if(!d.nodes.length){act('gbPaste');return true}break;
  case 'origin':if(!d.tray[Number(v)]?.nid){act('gbSource:'+v);return true}break;
  case 'tray':case 'composeHere':closeDialog();if(d.tray.length)act('gbOrganize');else act('gbPaste');return true;
  case 'useReply':u.read=false;u.organize=true;break;
  case 'close':if(!$('dialog').open&&t){u.transport=null;render();return true}break;
  }
  return false
};
function transport(d,t){
  const clip=t.type==='clip',ask=t.type==='ask';
  const title=t.type==='ask'&&t.title?t.title:(clip?'摘到笔记':ask?'继续追问':'分享笔记');
  const returning=clip&&d.request&&!d.proposal;
  return '<div id="sheet"><div class="gb-route"><div class="gb-kicker">'+
    icon(clip?'quote':'corner-up-left',16)+(clip?'放入「'+E(d.title)+'」':ask?'会话草稿':'笔记 · v'+t.n)+'</div>'+
    '<h1>'+title+'</h1>'+
    (clip?note(t.original?'选中想保留的句子，或直接修改。':'粘贴你想留下的那段话。'):
      ask?'<label class="gb-choice"><input id="gbInclude" type="checkbox" '+(t.include?'checked':'')+'>附上这次选取的内容</label>'+
        (t.include?'<blockquote>'+E(t.context)+'</blockquote>':''):
        '<label class="gb-choice"><input type="checkbox" id="gbTitle" '+(t.full?'checked':'')+'>包含标题</label>')+
    (clip||ask?'<textarea id="hostDraft" rows="'+(ask?4:7)+'" aria-label="'+(ask?'追问内容':'摘句原文')+'" placeholder="粘贴想保留的原句">'+E(t.value)+'</textarea>':
      '<div class="gb-print">'+(t.full?'<h2>'+E(t.title)+'</h2>':'')+E(t.value)+'</div>')+
    (t.needs?'<label class="gb-choice"><input id="gbReady" type="checkbox" '+(t.checked?'checked':'')+'>仍有提案或待核内容，仅带回当前确认稿</label>':'')+
    (returning?note('这是刚才请 dsh 写的那一段吗？点「用这版改稿」可以先看效果。'):'')+
    (!clip?note('复制后可以粘贴到任意文档。'):'')+
    '<div class="gb-actions">'+btn('gbReturn','返回笔记','chevron-left','light')+'<div class="grow"></div>'+
    (!clip?btn('gbAppend','放入 dsh 草稿','corner-up-left','light','',t.needs&&!t.checked):'')+
    (clip?btn('gbClip','摘下这句','plus',returning?'light':'primary')+(returning?btn('gbReply','用这版改稿','git-merge','primary'):''):btn('gbCopy','复制','copy','primary','',t.needs&&!t.checked))+'</div></div></div>'
}
host.revise=p=>{
  const warning=reason(p),b=block(p.bid);
  const reading=u.peek?readingText(current(),p):'';
  return '<section class="patch gb-proof">'+
    (u.peek?'<p class="gb-reading">'+E(reading)+'</p>':
      reviseTarget(p)+
      '<label class="gb-next"><span>'+icon('pen-line',15)+(p.after?'新增段落':p.before?'修改后':'正文')+'</span><textarea id="patchText" aria-label="修改提案文字" rows="'+
      Math.max(2,Math.min(8,Math.ceil(len(p.text)/24)))+'" placeholder="写下自己的表述">'+E(p.text)+'</textarea></label>')+
    '<div id="blocker" class="hint">'+E(warning)+'</div><div class="gb-actions">'+
    btn('later','稍后再改','clock','light')+btn('reject','放弃修改','','light')+ib('gbMore','ellipsis','更多修改操作','light')+'<div class="grow"></div>'+
    btn('accept',p.after?'添加到笔记':p.before?'替换原句':'写进笔记','check','primary','',!!warning)+'</div></section>'
};
host.sheet=d=>{
  const v=version(d),b=targetBlock(d),t=u.transport;
  const bar='<div class="paperbar gb-bar">'+
    btn('left','笔记'+icon('chevron-down',14),'notebook-tabs','light','打开笔记库')+
    '<div class="grow"></div>'+(!u.capture&&!t&&!db.intro&&!u.story?ib('menu','ellipsis','笔记选项','light'):'')+'</div>';
  if(!u.panel&&!t&&!u.capture&&(u.story||db.intro)){
    return '<section class="center">'+bar+'<div id="gb-demo-slot"></div></section>'
  }
  if(t)return '<section class="center">'+bar+transport(d,t)+'</section>';
  const editing=d.proposal&&u.proposalOpen;
  const locating=editing&&!block(d.proposal.bid);
  const arranging=!d.proposal&&d.tray.length&&(u.organize||d.example&&!u.read&&!originOf(d,b));
  if(!u.capture&&!u.panel&&!u.graph&&!locating&&(editing||arranging)){
    return '<section class="center">'+bar+braid(d,!!editing)+'</section>'
  }
  const waiting=d.tray.filter(it=>it.collected).length;
  const tools=(waiting&&!d.proposal?btn('gbOrganize','整理 '+waiting+' 条收藏','bookmark','light'):'')+
    (d.nodes.length?btn('showBoth','问答','messages-square','light'):'')+
    (d.sentQuestions?.length?btn('gbRequests','追问记录','history','light'):'')+
    (d.kind==='attention'?btn('gbDiagram',u.seeGraph?'收起图解':'看图解','activity','light'):'');
  return '<section class="center">'+bar+(u.graph?graph(d):'')+'<div id="sheet">'+
    '<article class="gb-note">'+
    (d.example?'<span class="gb-demo">示例</span>'+btn('gbLive','整理我的对话','arrow-right','light'):'')+
    '<h1 '+(u.capture?'class="gb-fixed-title"':'data-do="rename" tabindex="0" role="button"')+'>'+E(d.title)+'</h1>'+
    '<span id="sync" hidden>'+syncLabel()+'</span>'+
    (u.capture?captureView(d,u.capture):(tools?'<div class="gb-actions gb-tools">'+tools+'</div>':''))+
    (d.alt?btn('drafts','查看草稿','file-clock','amber'):'')+
    (d.kind==='formula'?btn('condition','调整前提','sliders-horizontal','link'):'')+
    (pending(d).length?btn('conditions',pending(d).length+' 段待复核','list','link'):'')+
    (d.proposal?locating?proposal(d.proposal):btn('resume','继续修改','pen-line','primary'):'')+
    (!u.capture&&!d.example&&!d.tray.length&&!words(d.blocks).trim()?'<div class="gb-start">'+
      note('直接写下想法，或在回答下方点「摘到笔记」。')+'</div>':'')+
    (u.capture?'':d.blocks.map((item,i)=>'<div class="gb-par">'+paragraph(d,item,i)+'</div>').join(''))+
    (u.seeGraph&&d.kind==='attention'?figure():'')+'</article></div></section>'
};
let pendingDraw;
host.draw=()=>{
  host.refreshNav();
  const lesson=$('gb-demo-slot');
  if(lesson&&!lesson.childElementCount)decisionExample(lesson,{state:db.story||(db.story={}),changed:host.save,start:()=>act('gbBegin')});
  cancelAnimationFrame(pendingDraw);
  pendingDraw=requestAnimationFrame(flowLines)
};
host.listen=()=>{
  let dragged;
  root.addEventListener('dragstart',e=>{
    const item=e.target.closest('.gb-quote[draggable=true]');
    if(!item)return;
    dragged=Number(item.dataset.index);
    e.dataTransfer.effectAllowed='move'
  },{signal:controller.signal});
  root.addEventListener('dragover',e=>{
    if(dragged!=null&&e.target.closest('.gb-quote'))e.preventDefault()
  },{signal:controller.signal});
  root.addEventListener('drop',e=>{
    const item=e.target.closest('.gb-quote');
    if(dragged==null||!item)return;
    e.preventDefault();reorder(dragged,Number(item.dataset.index));dragged=null
  },{signal:controller.signal});
  root.addEventListener('dragend',()=>{dragged=null},{signal:controller.signal});
  window.addEventListener('pagehide',host.flush,{signal:controller.signal});
  root.addEventListener('input',e=>{
    if(e.target.id==='hostDraft'&&u.transport)u.transport.value=e.target.value;
    if(e.target.id==='gbQuote'&&u.capture){const c=u.capture;c.value=e.target.value;const save=q('[data-do=gbSave]')||q('.primary[data-do=gbCollect]');if(save)save.disabled=!c.value.trim()||c.replace&&c.before===c.value}
  },{signal:controller.signal});
  root.addEventListener('change',e=>{
    if(e.target.id==='gbSelect'&&u.capture){u.capture.target=e.target.value;u.capture.before=block(e.target.value).t;render();return}
    const t=u.transport;
    if(!t)return;
    const key={gbTitle:'full',gbInclude:'include',gbReady:'checked'}[e.target.id];
    if(key){t[key]=e.target.checked;render()}
  },{signal:controller.signal});
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing&&!composing&&!$('dialog').open&&u.transport){
      e.preventDefault();e.stopImmediatePropagation();act('gbReturn')
    }
  },{capture:true,signal:controller.signal});
  $('dialog').addEventListener('close',()=>{$('app').inert=$('dialog').open},{signal:controller.signal});
};
