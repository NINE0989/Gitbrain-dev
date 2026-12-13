const root=host?.root||document, $=id=>root.getElementById(id),q=(s,p=root)=>p.querySelector(s),all=(s,p=root)=>[...p.querySelectorAll(s)];
const paneWidth=()=>host?root.host.clientWidth:innerWidth;
const selection=()=>root.getSelection?.()||window.getSelection();
const controller=new AbortController();
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(k,size=17)=>'<svg class="ic" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(icons[k]||icons.circle)+'</svg>';
const btn=(cmd,label='',glyph='',cls='',title='',disabled=false)=>'<button type="button" data-do="'+E(cmd)+'" class="btn '+cls+(label?'':' square')+'" '+(disabled?'disabled ':'')+(title?'title="'+E(title)+'" aria-label="'+E(title)+'"':'')+'>'+(glyph?icon(glyph):'')+label+'</button>';
const ib=(cmd,glyph,title,cls='')=>btn(cmd,'',glyph,cls,title);
const clone=o=>JSON.parse(JSON.stringify(o)),uid=()=>Math.random().toString(36).slice(2,11)+Date.now().toString(36);
const len=s=>[...s].length, cut=(s,n=22)=>len(s)>n?[...s].slice(0,n).join('')+'…':s;
const fmt=(tm,full=false)=>new Date(tm).toLocaleString('zh-CN',{...(full?{year:'numeric'}:{}),month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const mobile=()=>!!host||paneWidth()<=850,compact=()=>paneWidth()<=1080;
const logo='<svg viewBox="0 0 38 38" width="34" height="34" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M8 29C8 15 27 23 27 9M8 8v21M14 32C17 23 31 30 32 17"/><circle cx="8" cy="8" r="4"/><circle cx="27" cy="7" r="4"/><circle cx="8" cy="30" r="4"/></g></svg>';
const term='缩放点积注意力',original=term+'根据查询和键计算权重。';
const scaleText='将点积除以 √dₖ，限制其量级。';
const softText='把每个查询的分数转成权重。';
const joint=term+'先把查询与各键的点积除以 √dₖ，再用 softmax 得到权重，对值向量加权求和。';
const expText='查询用于查找，键用于匹配，值包含要汇总的信息。';
const rootQ='如何理解缩放点积注意力？';
function answer(text,extra='',extract=text){return {id:uid(),text,extra,extract,complete:true,time:Date.now()}}
function node(title,parent,a,context=[]){
 return {id:uid(),title,parent:parent?.id||'',parentAid:parent?.answers[parent.at].id||'',answers:[a],at:0,context,time:Date.now(),draft:''}
}
function pages(text){return text.replace(/\r\n?/g,'\n').split(/\n\s*\n/).map(t=>({id:uid(),t}))}
const words=blocks=>blocks.map(b=>b.t).join('\n\n');
function snapshot(d,n,label,record={},time=Date.now()){
 return clone({n,title:d.title,blocks:d.blocks,links:d.links,label,record,time})
}
function createDoc(title,body,kind='page'){
 const d={id:uid(),title:title.trim()||'未命名笔记',kind,blocks:pages(body),versions:[],nodes:[],trash:0,links:[],tray:[],rev:0,star:false,proposal:null};
 d.versions.push(snapshot(d,1,'创建笔记'));return d
}
function initial(){
 const d=createDoc('Transformer 学习笔记','目录 · '+term+'\n\n'+original+'\n\n下一节讨论多头注意力。','attention');
 const now=Date.now(),seed=d.blocks;
 d.versions=[];d.blocks=seed.slice(0,1);d.versions.push(snapshot(d,1,'创建笔记',{},now-864e5*2));
 d.blocks=seed.slice(0,2);d.versions.push(snapshot(d,2,'补充注意力定义',{},now-864e5));
 d.blocks=seed;d.versions.push(snapshot(d,3,'添加下一节提纲',{},now-3e5));d.star=true;
 const a=node(rootQ,null,answer(expText),[term]);
 const b=node('为什么要缩放？',a,answer('当查询和键的分量相互独立、均值为 0 且方差为 1 时，点积的方差会随维度增大。这可能让 softmax 的输出过于集中。', scaleText,scaleText),[term,expText]);
 const c=node('softmax 做什么？',a,answer(softText,'每个位置的权重非负，总和为 1。分数差越悬殊，最高分的位置越受关注。'),[term,expText]);
 d.nodes=[a,b,c];d.diagramId=seed[1].id;
 const e=createDoc('注意力计算例题','本例 dₖ = 64，原始点积分数为 16。\n\n除数 √dₖ = 8。\n\n缩放后得分为 16 ÷ 8 = 2。\n\n对照例保持 dₖ = 64。\n\n附录 · 点积与归一化','formula');
 e.links=[1,2].map(i=>({id:uid(),source:e.blocks[0].id,target:e.blocks[i].id,base:e.blocks[0].t})); e.versions=[snapshot(e,1,'算例与关联',{},now-864e5)];
 const f=createDoc('线性代数','向量的点积\n\n两个等长向量的对应分量相乘，再把结果加起来。\n\n点积既受方向影响，也受向量长度影响。','layers');
 const g=createDoc('概率与统计','条件概率\n\n袋子里放两颗红球、两颗蓝球，依次不放回地抽取。\n\n如果不知道第一次抽到了什么，第二次是红球的概率是多少？','prob');
 f.versions[0].time=now-1728e5;g.versions[0].time=now-2592e5;
 return {docs:[d,e,f,g],open:d.id,logged:true,permit:false}
}
const key='gitbrain.prototype.note.3';
let storage=true,saved,db;
try{if(host)throw Error();saved=localStorage.getItem(key);if(saved)db=JSON.parse(saved)}catch{storage=false}
const current=()=>db.docs.find(d=>d.id===db.open&&!d.trash);
const version=d=>d.versions.at(-1);
const nd=id=>current()?.nodes.find(n=>n.id===id);
const block=id=>current()?.blocks.find(b=>b.id===id);
const getA=n=>n?.answers[n.at],checked=()=>current().tray.filter(x=>x.on);
db=db||host?.restore()||initial();
if(host)host.start(db);
function dirty(d){const v=version(d);return d.title!==v.title||JSON.stringify(d.blocks)!==JSON.stringify(v.blocks)}
function pending(d){return d.links.filter(l=>d.blocks.find(b=>b.id===l.source)?.t!==l.base||!d.blocks.some(b=>b.id===l.target))}
function persist(){
 try{if(host)throw Error();localStorage.setItem(key,JSON.stringify(db));storage=true}catch{storage=false}
 if(host)host.save();
 if($('sync'))$('sync').innerHTML=syncLabel()
}
function fresh(d,opening=false){
 const b=d?.blocks.find(v=>v.id===d.diagramId)||d?.blocks[0];
 const i=b?.t.indexOf(term)??-1;
 const focus=d?.nodes[1]||d?.nodes[0];
 return {sel:b?{bid:b.id,from:Math.max(0,i),text:i!==-1?term:b.t}:null,
  focus:focus?.id,parent:focus?.id,left:false,panel:opening&&!host?'ask':'',graph:false,tray:false,dim:64,fly:'',style:'',peek:false,history:false,proposalOpen:!!d?.proposal&&!d.proposal.parked,reset:false,bring:[],omit:getA(focus)?.omit?.slice()||[],take:'',target:'all',mode:'auto',q:getA(focus)?.input||'',height:210,zoom:paneWidth()<542?Math.max(.45,(paneWidth()-16)/520):1,notesScroll:0,graphScroll:0}
}
let u=fresh(current(),db.logged&&current()?.kind==='attention'),task=null,toastTimer,saveTimer,online=true,fault='',scene='',cache={},resizeW=0;
function toast(msg,act='',label=''){
 clearTimeout(toastTimer);const target=$('dialog').open?$('dialogNotice'):$('snack');target.innerHTML=icon('info')+'<span>'+E(msg)+'</span>'+(act?btn(act,label):'');
 toastTimer=setTimeout(()=>target.innerHTML='',4200)
}
function closeDialog(){if($('dialog').open)$('dialog').close();scene=''}
function modal(title,body,footer='',name='',size=''){
 const m=$('dialog');scene=name;m.className=size;
 m.innerHTML='<div class="mhead"><h2>'+E(title)+'</h2>'+ib('close','x','关闭')+'</div><div class="mbody">'+body+'</div><div id="dialogNotice" role="status"></div>'+(footer?'<div class="mfoot">'+footer+'</div>':'');
 if(!m.open){if(host){m.show();$('app').inert=true}else m.showModal()}q('[autofocus]',m)?.focus();q('.mbody',m).scrollTop=0;
}
const foot=(act,l,dis=false,back='close',bk='取消')=>btn(back,bk,'','outline')+btn(act,l,'','primary','',dis);
const note=t=>'<p class="hint">'+t+'</p>', box=(t,cls='')=>'<div class="box '+cls+'">'+t+'</div>';
function append(d,label,record={}){
 if(!dirty(d)&&!record.force)return false;
 d.versions.push(snapshot(d,version(d).n+1,label,record));
 if(d.proposal)d.proposal.stale='version';
 persist();return true
}
function sync(d=current()){
 clearTimeout(saveTimer);
 if(!d||!db.logged)return false;
 if(!online){persist();toast('仅本机草稿，恢复连接后再试','sync','保存状态');return false}
 if(len(d.title)>100||len(words(d.blocks))>50000){toast('内容超限，请缩短后保存');return false}
 if(!d.title.trim())d.title='未命名笔记';
 const added=append(d,'手动编辑');persist();
 if(added)render();return true
}
function schedule(){
 persist();clearTimeout(saveTimer);
 if(online)saveTimer=setTimeout(()=>{if(!root.activeElement?.matches('.edit:focus')||!composing)sync()},2000)
}
function switchTo(d,opening=false){
 clearTimeout(saveTimer);closeDialog();closeFly();
 db.open=d?.id||'';u=fresh(d,opening);u.left=false;
 if(d?.proposal?.waiting)u.proposalOpen=true;
 persist();render(true)
}
function syncLabel(){
 if(host&&current())return (dirty(current())?'编辑中 · ':'')+'v'+version(current()).n+icon('history',14);
 const d=current();if(!d)return '';
 return (!storage?icon('cloud-off')+'本次会话':dirty(d)?icon('clock')+(online?'本机已存':'等待同步'):icon('check-check')+'已保存')+'<span class="sep"></span>v'+version(d).n
}
function download(name,text,type='text/plain'){
 const a=document.createElement('a');a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.href=URL.createObjectURL(new Blob([text],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}
async function copyText(text){
 try{if(fault==='clipboard'){fault='';throw Error()}await navigator.clipboard.writeText(text);toast('已复制到剪贴板')}
 catch{modal('尚未复制',note('剪贴板不可用。请手动复制已选的文字，或下载同一份内容。')+'<textarea id="manualCopy" readonly>'+E(text)+'</textarea>',btn('close','关闭')+btn('copyDownload','下载文本','download','primary'));$('manualCopy').select()}
}
