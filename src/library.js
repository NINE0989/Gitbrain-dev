function listModal(){
 const d=current();
 modal('打开笔记','<input placeholder="输入标题查找" id="search" autofocus>'+db.docs.filter(v=>!v.trash).sort((a,b)=>version(b).time-version(a).time).map(v=>
 '<button class="result" data-doc="'+E(v.title.toLowerCase())+'" data-do="doc:'+v.id+'">'+icon('file-text')+'<span>'+E(v.title)+'<small>'+E(cut(words(v.blocks),30))+' · '+fmt(version(v).time)+'</small></span>'+(d===v?icon('check'):'')+'</button>').join('')+'<p class="hint" id="noResults" hidden>未找到笔记，清空搜索词再试。</p>',btn('new','新建笔记','plus','primary'),'search')
}
function newDoc(){
 modal('新建笔记','<input autofocus id="ntitle" placeholder="未命名笔记"><textarea id="ntext" rows="6" placeholder="粘贴已有笔记，或保持空白…"></textarea><div id="size" class="hint">纯文本 · 空行分段 · 最多 50,000 字</div><div id="np"></div>',btn('close','取消')+btn('newPreview','预览','eye','outline')+btn('create','创建笔记','plus','primary'),'new')
}
function validateText(){
 const title=$('ntitle').value.trim(),text=$('ntext').value.replace(/\r\n?/g,'\n');
 const diff=Math.max(len(text)-50000,len(title)-100);
 $('size').textContent=diff>0?'请减少 '+diff+' 个字符（标题 100 字，正文 50,000 字）':len(text)+' / 50,000 · 空行分段';
 q('[data-do="create"]').disabled=diff>0;$('np').innerHTML='';
 return diff>0?null:{title,text}
}
function docMenu(d){
 cache.item=d.id;
 modal(d.title,'<div class="menulist">'+btn('rename:'+d.id,'重命名','pencil')+btn('duplicate:'+d.id,'另存副本','copy')+
 (d===current()?btn('version:0','版本历史与比较','history')+btn('export','复制净稿或带回会话','copy')+btn('questions','本稿问题','history')+btn('graph','查看分支图','git-branch')+btn('sync','保存状态','check-check')+btn('tray','查看摘句','quote')+btn('manual','粘贴材料','clipboard')+btn('pack','保存私有包','archive')+btn('demo','演示情境','flask-conical'):'')+
 btn('delete:'+d.id,'移入回收站','trash-2','danger')+'</div>')
}
function trash(){
 modal('回收站',note('本地演示 · 保留 30 天，到期后在下次打开原型时清理。')+db.docs.filter(d=>d.trash).map(d=>box('<b>'+E(d.title)+'</b>'+note('到期 '+fmt(d.trash+30*864e5,true))+btn('undoDelete:'+d.id,'还原','undo-2')+btn('purge:'+d.id,'永久删除','trash-2','danger'))).join('')+(!db.docs.some(d=>d.trash)?box('回收站为空'):''))
}
function exportView(){
 if(host)return host.handoff();
 const d=current();if(!sync())return;const v=version(d),needs=!!(d.proposal||pending(d).length);
 cache.exportN=v.n;
 modal('已确认的正文 · v'+v.n,'<label><input type="checkbox" id="withTitle" checked>包含标题</label>'+
 note('仅包含这一版正文，不含回答、提案和图解。请自行检查个人信息。')+
 '<textarea readonly id="plain" rows="8"></textarea>'+
 (needs?'<label class="warn"><input type="checkbox" id="still">还有 '+pending(d).length+' 项待复核、'+(d.proposal?1:0)+' 份待审提案，仍按当前正文导出</label>':''),
 btn('takeToHost',host?'插入会话草稿':'放入输入框','corner-down-right','primary')+btn('handover','只带几句')+'<div class="grow"></div>'+btn('copy','复制','copy','outline')+btn('download','TXT','download','','下载 TXT'),'export');exportText()
}
function exportText(){
 const d=current(),v=version(d),text=($('withTitle').checked?v.title+'\n\n':'')+words(v.blocks);
 $('plain').value=text;
 for(const id of ['copy','download','takeToHost'])q('[data-do="'+id+'"]').disabled=($('still')&&!$('still').checked)||!words(v.blocks).trim();
 return text
}
function hostClips(){
 modal('从 dsh 取材',note('模拟单次授权 · 个人空间 / '+E(current().title)+'。仅使用下方勾选的片段，不访问宿主会话。可手动粘贴替换。')+
 [scaleText,softText].map((text,i)=>'<div class="box"><label><input type="checkbox" data-host="'+i+'" checked>片段 '+(i+1)+'</label><textarea rows="2" id="frag'+i+'">'+E(text)+'</textarea></div>').join('')+
 '<p id="hc">仅带入 2 条 · 不写入正文</p>',(db.permit?btn('revoke','撤销授权','unlink','danger'):'')+foot('grant','允许并带入'),'host')
}
function carry(handover=false,reorder=false){
 const extra=reorder?$('additional')?.value||'':'';
 const d=current();
 if(!reorder&&(handover||!u.bring.length))u.bring=[...d.blocks.map(b=>b.t),...d.tray.map(t=>t.text)].map(text=>({text,on:false}));
 modal(handover?'继续聊 · 自选材料':'只带几句',note('只复制勾选的文字。外部宿主是否使用记忆由其设置决定。')+
 u.bring.map((v,i)=>'<div class="hrow"><input aria-label="带上第 '+(i+1)+' 条" data-bring="'+i+'" type="checkbox" '+(v.on?'checked':'')+'><textarea rows="2" data-btext="'+i+'">'+E(v.text)+'</textarea>'+ib('bringUp:'+i,'arrow-up','上移')+'</div>').join('')+
 (handover?'<textarea id="additional" placeholder="补充当前问题">'+E(extra)+'</textarea>':''),
 foot(handover?'copyCarry':'doneCarry',handover?'复制所选文字':'使用这些片段'),handover?'handover':'carry')
}
function questions(){
 const d=current();modal('本稿问题','<input id="findQ" placeholder="按问题查找" autofocus>'+d.nodes.slice().reverse().map(n=>'<section data-question="'+E(n.title.toLowerCase())+'"><h4>'+E(n.title)+'</h4>'+
 n.answers.map((a,i)=>{const v=d.versions.find(v=>v.record.items?.some(t=>t.aid===a.id));return btn('see:'+n.id+':'+i,'回答 '+(i+1)+(v?' · 曾用于 v'+v.n:' · 未参与写入')+(n.id===u.parent&&i===n.at?' · 正在追问':''),'message-square','outline')}).join('')+'</section>').join('')+'<p id="noResults" hidden>没有匹配问题，请清空条件。</p>',btn('blank','从空白再问','plus','primary'),'questions')
}
function see(id,i){
 const n=nd(id),a=n?.answers[i];if(!a)return toast('这次回答已不可用');
 modal(n.title,note('回答 '+(i+1)+' · 历史快照 · 未核实')+box(E(a.text)+' '+E(a.extra))+note('查看不会替换原问题、未发输入和下一问的上下文。'),btn('close','返回原段')+btn('fromOld:'+id+':'+i,'从这次回答追问','git-branch','primary','',!a.complete))
}
function pack(){
 if(!sync())return;
 modal('导出私有包',note('包含正文、版本、历史问题、回答与取材。排除未决提案、输入草稿和授权。请勿公开分享。')+box(E(current().title)),foot('packDownload','下载私有包'))
}
function safeDoc(d){
 const str=t=>typeof t==='string',id=t=>str(t)&&/^[a-z0-9]{6,32}$/.test(t),ids=list=>Array.isArray(list)&&list.every(x=>id(x.id))&&new Set(list.map(x=>x.id)).size===list.length;
 const blocks=b=>ids(b)&&b.length&&b.every(x=>str(x.t))&&len(words(b))<=50000;
 const links=l=>ids(l)&&l.every(x=>id(x.source)&&id(x.target)&&str(x.base));
 if(!id(d.id)||!str(d.title)||len(d.title)>100||!blocks(d.blocks)||!links(d.links)||!['attention','page','layers','formula','prob'].includes(d.kind)||!ids(d.nodes)||d.nodes.length>500||!ids(d.tray)||!Number.isSafeInteger(d.rev))return false;
 const known=new Map();
 for(const n of d.nodes){
  if(!str(n.title)||!ids(n.answers)||!n.answers.length||!Number.isInteger(n.at)||!n.answers[n.at]||!Array.isArray(n.context)||!n.context.every(str)||!str(n.draft))return false;
  if(n.parent&&!known.get(n.parent)?.has(n.parentAid))return false;
  if(!n.answers.every(a=>str(a.text)&&str(a.extract)&&str(a.extra)))return false;
  known.set(n.id,new Set(n.answers.map(a=>a.id)))
 }
 const mat=x=>str(x.text)&&str(x.title)&&(!x.nid||known.get(x.nid)?.has(x.aid));
 return d.tray.every(mat)&&Array.isArray(d.versions)&&d.versions.length&&!dirty(d)&&d.versions.every((v,i)=>v.n===i+1&&str(v.title)&&str(v.label)&&Number.isFinite(v.time)&&blocks(v.blocks)&&links(v.links)&&v.record&&(!v.record.items||Array.isArray(v.record.items)&&v.record.items.every(mat))&&(!v.record.restored||Number.isInteger(v.record.restored)&&v.record.restored>0&&v.record.restored<v.n))
}
$('upload').onchange=async()=>{
 const f=$('upload').files[0];$('upload').value='';if(!f)return;
 try{
  if(f.size>5000000)throw Error();
  const obj=JSON.parse(await f.text()),d=obj.doc;
  if(!db.logged||obj.format!=='GitBrain-local-1'||!safeDoc(d))throw Error();
  d.id=uid();d.trash=0;d.proposal=null;delete d.alt;d.nodes.forEach(n=>{n.draft='';n.answers.forEach(a=>{delete a.input;delete a.omit})});cache.import=d;
  modal('导入一份独立副本',box(E(d.title))+note(d.versions.length+' 个版本 · '+d.nodes.length+' 个问题。不会替换已有笔记或恢复外部授权。'),foot('import','新建副本'))
 }catch{toast('格式、版本、大小或来源关系无效，未导入')}
}
function settings(){
 modal('个人空间',note(storage?'演示数据仅保存在当前浏览器，未连接云端与真实模型。':'当前环境无法持久保存。关闭前请下载需要的笔记。')+
 '<div class="menulist">'+btn('demo','演示情境与异常','flask-conical')+btn('upload','导入私有包','upload')+
 (db.permit?btn('revoke','撤销 dsh 演示授权','unlink'):'')+btn('logout','退出演示身份','log-out')+'</div>')
}
function demo(){
 modal('演示情境',note('笔记可直接编辑，回答使用本地示例。重现以下场景只会新建演示副本，保留现有笔记。')+
 '<div class="menulist">'+[['fresh','重新体验 · 两条分支'],['read','从安静阅读开始'],['formula','条件变化 · 试算与复核'],['missing','原段被另一窗口删除'],['withdraw','已用材料被撤回'],['lost','提交后回执丢失'],['drafts','同稿的两份离线草稿'],['conflict','本机标题与另一端公式冲突']].map(([k,t])=>btn('sample:'+k,t,'play')).join('')+'</div><h4>当前笔记 · 下一次操作</h4><div class="hrow wrap">'+
 [['stream','回答中断'],['empty','空提案'],['receipt','回执丢失'],['clipboard','复制受阻'],['expire','身份过期'],['disk','存储已满']].map(([k,t])=>btn('fault:'+k,t,'','outline')).join('')+btn('offline',online?'模拟断网':'恢复连接','cloud-off','outline')+'</div>',btn('close','关闭'),'demo')
}
function sample(k){
 const d=initial().docs[k==='formula'?1:0];if(host)d.example=true;db.docs.unshift(d);online=true;fault='';
 switchTo(d,k==='fresh');
 if(['missing','withdraw','lost'].includes(k)){
  const items=d.nodes.slice(1).map(n=>({id:uid(),title:n.title,text:getA(n).extract,nid:n.id,aid:getA(n).id,condition:'',on:true}));
  d.tray=items;beginProposal({bid:d.diagramId,before:original,text:joint,items:clone(items),multi:true});d.proposal.text=joint.replace('再用','随后用');
  if(k==='missing'){d.blocks.splice(1,1);append(d,'另一窗口删除原段')}
  if(k==='withdraw')reviseTray(t=>t[1].on=false);
  if(k==='lost'){fault='receipt';confirmPatch()}
  persist();render()
 }
 if(k==='drafts'||k==='conflict'){
  d.alt={title:'我的注意力复习笔记',base:3,text:words(d.blocks)};
  if(k==='conflict'){d.blocks[1].t=joint;append(d,'另一端修正公式')}
  persist();render();drafts(k==='conflict')
 }
}
function drafts(conflict){
 const d=current(),v=version(d);
 modal(conflict?'草稿基线已变化':'发现两份本机草稿',
 box('已确认 v'+v.n+'　'+E(d.title)+'<p>'+E(v.blocks[1]?.t)+'</p>')+
 box('本机 A · 基于 v3　'+E(d.alt.title)+note(E(d.alt.text))+btn('altTitle','复制本机标题','copy'))+
 (conflict?note('保留目前的公式，确认只带回本机标题。'):box('本机 B · 基于 v3　考前复习'+note('另一份标题与正文均保留在独立副本。'))),
 btn('close',conflict?'继续编辑 v'+v.n:'暂缓')+btn('keepDraft','另存 A')+btn('applyTitle',conflict?'只合入标题':'继续 A，另存 B','check','primary'), 'drafts')
}
