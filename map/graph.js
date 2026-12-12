// Curated views only select and position nodes. Edges always come from the source records.
const lanes={Q:'#476f9c',E:'#007c82',C:'#2677a8',I:'#7952b3',N:'#2f68b8',D:'#aa561e',F:'#11775d',T:'#a34765',R:'#b74340',S:'#4f6085'};
const presets={
 '开题与需求':['Q06 Q07 Q08','E23 E24 E25','I21 I22 I23','N01 N02 N03','D21 D22 D23','F04 F06 F09','T05 T03 T09'],
 '从探索到成稿':['Q03 Q04 Q05','E04 E52 E33','I02 I03 I32','N02 N04 N03','D72 D51 D53','F07 F14 F11','T03 T05 T09'],
 '组会决策':['E01 E02 E71 E73','D80 D81 D82 D83 D84 R02','F07 F09 F11 F14 F20','T03 T04 T05 T08'],
 '重新开始': ['Q02 Q01 C09','E09 C11 C06 E04','I05 I04 I02','N07 N06 N02','D06 F19 D02','T07 F18 T04'],
 '多支写回':['E01 E04 E05 E08','C03 C04 C06 C08','I01 I02 I03','N01 N02 N03','F04 F06 F07 F08 F09 F10 F11','T02 T03 T05'],
 '改变前提':['E02 E04 E07','C06 C08 I02','I03 N02 N04','D04 D05 F13','F14 T01 T02','T03 T05'],
 '载体选择':['E02 E06 E08','C05 C07 C08 C09','I04 C10 C11','N05 N06 D02','F12 F18 T04'],
 '用户任务':['E01 E02 E03 E04 E05 E06 E07 E08 E71 E72 E73','I01 I02 I03 I04 I05','N01 N02 N03 N04 N05 N06 N07','D01 D02 D03 D04 D05 D06'],
 '竞品全景':['Q01 Q02','C01 C02 C03 C04 C05 C06 C07 C08 C09 C10 C11','I01 I02 I03 I04 I05','N01 N02 N03 N04 N05 N06 N07'],
 '交付范围':['N01 N02 N03 N04 N05 N06 N07',rows.filter(r=>r.id[0]==='F').map(r=>r.id).join(' '),'S01 S02 S03 S04 S05','R01 T01 T02 T03 T04 T05 T06 T07 T08 T09']
};
for(const [name,idx] of [['意图与上下文','08'],['学习与回访','09'],['写作与决策','10'],['探索界面','11']]){
 const part=rows.filter(r=>r.file.startsWith(idx));
 if(part.length)presets[name]=['Q','E','I','D','N','T'].map(k=>part.filter(r=>r.id[0]===k).map(r=>r.id).join(' ')).filter(Boolean)
}
const grouped=ids=>Object.keys(kinds).map(k=>ids.filter(id=>id[0]===k)).filter(c=>c.length);
const themes=Object.keys(presets);
$('theme').innerHTML=[...themes,'全部条目','当前节点'].map(x=>'<option>'+x+'</option>').join('');
const labels={E23:'开题 · 第 7 页',E24:'开题 · 第 9 页',E25:'开题 · 第 8、10 页',D00:'原案对照',D82:'交互演示',E09:'外部个案',E52:'24 人 · 实验',E33:'184 人 · 实验',E71:'平台研究',E04:'24 人 · 5 天',E03:'英国 · 1,054 人',E05:'两项研究',C01:'工作流比较',C11:'官方说明',T02:'合成反例已跑',F13:'实验',F14:'实验'};
const aliases={E23:'选中「缩放点积注意力」',E24:'缩放和 softmax 分开问',E25:'确认写入，才有新版本',Q06:'读到生词，如何原地提问？',Q07:'两条追问怎样互不干扰？',Q08:'回答何时成为我的笔记？',F07:'勾选要写进稿子的原句',F14:'改了条件，分段复核',F11:'从成稿回查当时的原话',E04:'分支帮助探索，整理仍有成本',E52:'更符合意图 ≠ 整体质量更高',E33:'自己扩写后，还记得点子来源吗',I02:'先分清条件，再选要写的内容',I03:'标出变化，判断权留给作者',I32:'改过措辞，想法仍可能来自 AI',Q03:'几条追问怎样写成一段话？',Q04:'条件变了，哪几处要重看？',Q05:'谁能说清一句结论的依据？'};
const summaries={
 Q06:'从看不懂的术语出发。只想弄明白，不想改动原文，能否问完就走？',
 Q07:'同一段解释引出两个方向，哪些材料应该跟到下一轮？',
 Q08:'保留一段解释、提出修改、接受写入和恢复旧版，各自改变了什么？',
 E23:'开题用 Transformer 举例。先解释选区，可以继续追问，也可以提出修改。',
 E24:'从同一问题向下探索。默认只沿父问题向上取背景，图谱按需展开。',
 E25:'在原文里看增删，用户能改、能拒绝。确认后从 v4 回到当时的问题。',
 I21:'只想读懂就回到原段。保存一条回答，不应迫使人把它写进笔记。',
 I22:'两条回答可以互补。提问时默认分开，需要总结时再挑两边有用的句子。',
 I23:'选中一个词不等于同意改整句。先展示具体范围，再决定要不要写入。',
 D00:'看原案 16 页、后续讨论与本次研究建议分别说了什么。',
 D72:'只比较适用条件、结论和依据。保留两个不同条件下的正确答案。',
 D51:'把台上讲解改成独立阅读材料，先圈出需要重写的两处。',
 D53:'点开成稿中的一句话，分开看写作过程与支持这句话的材料。',
 F07:'采用、备用和排除只作用于当前草拟。确认前正文始终不动。',
 F14:'只列已建立关联的段。保留、改写或暂缓，由作者逐项决定。',
 F11:'查看增删、来源和人工修改。恢复旧稿时新增版本，保留中间历史。',
 T03:'比较日常工具、可查来源的修订，以及额外提供关联提醒的版本。',
 T05:'27 个待测场景。覆盖开题要求、错误写回、权限、恢复与导出。',
 T09:'让同伴判断是哪一轮先提起、谁改了字、资料能否支持当前说法。',
 N02:'知道每个结论沿用的前提，允许把不同分支的片段组合起来。',
 N04:'修改笔记中某个算例的条件，哪些推导也该重新检查？',
 N03:'看清具体增删，拒绝误改，必要时能解释并撤回曾经的决定。',
 Q03:'从课堂笔记到一页成稿，作者在哪里做出保留、删减和改写的决定？',
 Q04:'把演讲改为独立阅读材料。没有出现“演讲”的句子，也可能需要改。',
 Q05:'谁提出，谁改写，什么证据支持？三个问题需要不同的回答。',
 E04:'165 个会话中创建了 79 个分支。有人靠提示模板手动转移总结。',
 E52:'IntentWeaver 的盲评显示高层目标落实改善，整体质量未见显著差异。',
 E33:'AI 提议、本人展开。一周后，点子来源答对的预测概率为 37.7%。',
 I03:'字没动，前提可能已经变了。列出直接影响，再由人确认是否修改。',
 I32:'保留问题、摘句和改后稿。不要用文字相似程度倒推作者贡献。',
 Q02:'是想清空视野，还是不想再把旧指令发给模型？两者的解法不同。',
 Q01:'先找回真实的交付物，再找最后一次改主意的位置。',
 C09:'ChatGPT、dsh、Obsidian 和独立 Web 的权限与交付边界。',
 E09:'公开编程对话中出现了整理重启提示的请求，换窗的效果未知。',
 C11:'非个性化临时聊天会关闭插件，交接不能只靠插件。',
 C06:'一条合并路径只取前五组。第六轮才改的决定可能被漏掉。',
 I05:'摘要会记住被废弃的要求，空白重开又可能丢掉有效条件。',
 I04:'输入在哪里开始，与哪份稿件才是最终版本，是两个选择。',
 I02:'两个相反回答可以在各自条件下都成立。浏览过也不代表采用。',
 N07:'默认不带历史。用户自己选定本轮仍有效的要求。',
 D06:'空白重写、只拿几句、先独立再核对，哪种成本最低？',
 F19:'新建无父节点，旧会话仍可回看，不默认附带摘要。'
};
let selected=innerWidth<721?'Q06':'E23', view='preset', visible=[], positions={}, edges=[], linkFrom='', scale=1, tx=24, ty=18;
const space=$('space'), W=307,H=172,DX=403,DY=209;
function plain(r){
 const t=r.body.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/^(?:场景与入口|状态与数据|异常与验收)　/,'').replace(/^\d+\. |^- /,'').replace(/\n/g,' ');
 return summaries[r.id]||t.slice(0,90)
}
function transform(){
 $('surface').style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
 space.style.backgroundSize=(20*scale)+'px '+(20*scale)+'px';space.style.backgroundPosition=tx+'px '+ty+'px';
 $('zoom').textContent=Math.round(scale*100)+'%'
}
function zoom(f,x=space.clientWidth/2,y=space.clientHeight/2){
 const next=Math.min(2.2,Math.max(.055,scale*f));
 tx=x-(x-tx)*next/scale;ty=y-(y-ty)*next/scale;scale=next;transform()
}
function reset(fit=false){
 const p=Object.values(positions),xs=p.map(v=>v.x),ys=p.map(v=>v.y);
 if(!p.length)return;
 const loX=Math.min(...xs),loY=Math.min(...ys)-55;
 const w=Math.max(...xs)+W-loX,h=Math.max(...ys)+H-loY;
 const width=space.clientWidth,height=space.clientHeight;
 scale=fit?Math.min(1.2,(width-54)/w,(height-86)/h):Math.max(.69,Math.min(1.11,(width-64)/(width>1050?2*DX+W:width>720?DX+W:W)));
 tx=fit?(width-w*scale)/2-loX*scale:Math.max(22,(width-scale*(width>1050?2*DX+W:width>720?DX+W:W))/2);
 ty=fit?(height-50-h*scale)/2-loY*scale:19;
 transform()
}
function neighborhood(id,forward){
 return forward?rows.filter(r=>r.refs.includes(id)).map(r=>r.id):byId.get(id).refs
}
function lineage(id,forward){
 const seen=new Set([id]),cols=[[id]];
 while(cols.length){
   const layer=[...new Set(cols.at(-1).flatMap(i=>neighborhood(i,forward)))].filter(i=>!seen.has(i));
   if(!layer.length)break;
   layer.forEach(i=>seen.add(i));cols.push(layer)
 }
 return forward?cols:cols.reverse()
}
function layout(){
 const theme=$('theme').value;
 let cols;
 if(view==='neighbors')cols=[neighborhood(selected,false),[selected],neighborhood(selected,true)].filter(a=>a.length);
 else if(view==='anc'||view==='desc')cols=lineage(selected,view==='desc');
 else if(theme==='全部条目')cols=grouped(rows.map(r=>r.id));
 else cols=presets[theme].map(c=>c.split(' '));
 visible=cols.flat();positions={};
 if(!visible.includes(selected))selected=visible[0];
 if(!visible.every(id=>byId.has(id)))throw Error('视图引用了不存在的研究条目');
 let html='';
 cols.forEach((col,x)=>{
  const headers=[...new Set(col.map(i=>kinds[i[0]]))];
  const heading=headers.length>2?'关联条目':headers.join(' / ');
  html+='<div class="lane" style="left:'+x*DX+'px;top:0;--color:'+lanes[col[0][0]]+'"><span><i></i>'+heading+'</span><b>'+col.length+'</b></div>';
  col.forEach((id,y)=>{
    const r=byId.get(id),type=id[0],num=notes.filter(n=>n.item===id).length;
    const urls=(r.body.match(/\]\(https:\/\//g)||[]).length;
    const status=labels[id]||({Q:'研究问题',I:'待检验推论',D:'候选方案',N:'需求假设',F:r.title.split('　')[0],T:'待验证',S:'拟议约束',R:'需评审',E:'研究记录',C:'产品走查'})[type];
    const pos=positions[id]={x:x*DX,y:55+y*DY};
    html+='<button class="node" data-id="'+id+'" style="left:'+pos.x+'px;top:'+pos.y+'px;--color:'+lanes[type]+'"><small>'+kinds[type]+'<span>'+id+'</span></small><strong>'+
     esc(aliases[id]||r.title.replace(/^(P\d|实验)　/,''))+'</strong><span class="clip">'+esc(plain(r))+'</span><span class="meta"><span>'+
     (urls?urls+' 个出处':r.refs.length+' 条依据')+(num?' · '+num+' 条评议':'')+'</span><em>'+esc(status)+'</em></span></button>'
  })
 });
 $('cards').innerHTML=html;
 edges=visible.flatMap(id=>byId.get(id).refs.filter(ref=>positions[ref]).map(ref=>[ref,id,false]));
 for(const n of notes)if(n.action==='关联' && positions[n.reason] && positions[n.item])edges.push([n.reason,n.item,true]);
 for(const k of ['neighbors','anc','desc'])$(k).classList.toggle('chosen',view===k);
 reset();paint()
}
function paint(){
 const stage='QECINDFSTR'.indexOf(selected[0]);
 document.querySelectorAll('[data-step]').forEach((b,i)=>b.classList.toggle('current',view==='preset'&&$('theme').value==='开题与需求'&&i===[0,1,1,2,3,4,5,5,6,6][stage]));
 document.querySelectorAll('.node').forEach(b=>b.classList.toggle('hot',b.dataset.id===selected));
 $('selected').textContent=linkFrom?'选择终点 · '+linkFrom+' →':selected;
 const show=edges.filter(([a,b,f])=>f||a===selected||b===selected||(positions[b].x-positions[a].x===DX && $('theme').value!=='全部条目' && Math.abs(positions[b].y-positions[a].y)<=2*DY));
 $('stats').textContent=visible.length+' / '+rows.length+' 个节点　·　显示 '+show.length+' / '+edges.length+' 条视内关系';
 $('wires').innerHTML=show.sort((a,b)=>Number(a.includes(selected))-Number(b.includes(selected))).map(([a,b,proposed])=>{
   const x=positions[a].x+W,y=positions[a].y+H/2,u=positions[b].x,v=positions[b].y+H/2;
   const color=proposed?'#cd7926':lanes[a[0]],hot=a===selected||b===selected;
   const gap=u-x,dist=Math.max(45,Math.abs(gap)*.49);
   const path=gap>0?'M'+x+' '+y+' C'+(x+dist)+' '+y+' '+(u-dist)+' '+v+' '+u+' '+v:
    'M'+x+' '+y+' C'+(x+64)+' '+y+' '+(x+64)+' '+(y+109)+' '+x+' '+(y+109)+' H'+u+' C'+(u-57)+' '+(y+109)+' '+(u-57)+' '+v+' '+u+' '+v;
   return '<g opacity="'+(hot||proposed?1:.33)+'"><path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+(hot?2.5:1.5)+'" '+(proposed?'stroke-dasharray="6 5"':'')+'/><path d="M'+(u-16)+' '+(v-4)+'l9 4 -9 4z" fill="'+color+'"/></g>'
 }).join('')
}
function focusNode(){
 const p=positions[selected];if(!p)return;
 tx=Math.min(450,space.clientWidth/2)-scale*(p.x+W/2);
 ty=Math.max(80,(space.clientHeight-60-scale*H)/2)-scale*p.y;transform()
}
function switchGraph(id,kind){
 selected=id;linkFrom='';view=kind;$('theme').value='当前节点';layout();
 if(kind==='anc'||kind==='neighbors')focusNode()
}
function pick(id){
 if(linkFrom && linkFrom!==id){
   const source=linkFrom;linkFrom='';selected=id;paint();
   if(byId.get(id).refs.includes(source))return toast('已有此依据。');
   edit('关联',byId.get(id));
   $('reason').value=source;$('reason').readOnly=true;$('why').textContent=source+' → '+id+'　如何支持、限制或反驳？';
   return
 }
 selected=id;paint()
}
function readNode(){
 const next='#'+selected;
 if(location.hash===next)show();else location.hash=next
}
function updateMap(){
 document.body.classList.toggle('canvas',!location.hash||location.hash==='#map');
 $('mapBtn').textContent=document.body.classList.contains('canvas')?'阅读模式':'返回地图';
 if(!document.body.classList.contains('canvas'))return;
 if(!visible.length){const target=selected;layout();if(!positions[target])switchGraph(target,'neighbors')}
 else{
   if(!positions[selected])switchGraph(selected,'neighbors');
   else {paint();transform(); const p=positions[selected];if(tx+p.x*scale<0||tx+(p.x+W)*scale>space.clientWidth||ty+p.y*scale<0||ty+(p.y+H)*scale>space.clientHeight)focusNode()}
 }
}
$('mapBtn').onclick=()=>{
 if(document.body.classList.contains('canvas'))readNode();
 else {selected=current.id;location.hash='map'}
};
$('readBtn').onclick=readNode;
$('theme').onchange=()=>{linkFrom='';view=$('theme').value==='当前节点'?'neighbors':'preset';layout()};
for(const k of ['neighbors','anc','desc'])$(k).onclick=()=>switchGraph(selected,k);
$('linkBtn').onclick=()=>{
 linkFrom=linkFrom?'':selected;paint();toast(linkFrom?'单击要关联的目标节点。再按一次关联提案可取消。':'已取消')
};
$('reset').onclick=()=>layout();$('fit').onclick=()=>reset(true);
$('plus').onclick=()=>zoom(1.2);$('minus').onclick=()=>zoom(1/1.2);
space.onwheel=e=>{
 e.preventDefault();const r=space.getBoundingClientRect();zoom(Math.exp(-Math.max(-180,Math.min(180,e.deltaY))*.0017),e.clientX-r.left,e.clientY-r.top)
};
let drag=null;
const trailSteps=['Q06','E23','I21','N01','D21','F04','T05'];
let storyIndex=0;
function goStage(i){
  const theme=$('theme');
  if(theme.value!=='开题与需求'){theme.value='开题与需求';view='preset';layout()}
  storyIndex=Math.max(0,Math.min(i,6));
  selected=trailSteps[storyIndex];
  const p=positions[selected];const count=space.clientWidth>1050?3:space.clientWidth>720?2:1;
  const start=Math.min(7-count,Math.max(0,storyIndex-Math.floor(count/2)));
  reset();tx-=start*DX*scale;ty=19;transform();paint()
}
$('steps').innerHTML=['问题','原案','推论','需求','构想','功能','验证'].map((label,i)=>'<button data-step="'+i+'">'+label+'</button>').join('');
$('steps').onclick=e=>{if(e.target.dataset.step)goStage(+e.target.dataset.step)};
$('plan').onclick=()=>location.hash='D00';
$('brief').onclick=()=>location.hash='D80';
$('demo').onclick=()=>location.hash='D82';
$('spec').onclick=()=>location.hash='S01';
space.onpointerdown=e=>{
 if(e.target.closest('.tray')||e.button!==0||drag)return;
 const b=e.target.closest('.node'),id=b?.dataset.id;
 drag={x:e.clientX,y:e.clientY,id,b,origin:id?{...positions[id]}:{x:tx,y:ty},moved:false,pointer:e.pointerId};
 space.setPointerCapture(e.pointerId)
};
space.onpointermove=e=>{
 if(!drag||drag.pointer!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.moved&&Math.hypot(dx,dy)<4)return;
 drag.moved=true;
 if(!drag.id){tx=drag.origin.x+dx;ty=drag.origin.y+dy;transform()}
 else{
  const p=positions[drag.id];p.x=drag.origin.x+dx/scale;p.y=drag.origin.y+dy/scale;
  drag.b.style.left=p.x+'px';drag.b.style.top=p.y+'px';paint()
 }
};
let lastTap={};
space.onpointerup=e=>{
 if(!drag||drag.pointer!==e.pointerId)return;
 const {id,moved}=drag;drag=null;
 if(!id||moved)return;
 if(!linkFrom && lastTap.id===id&&Date.now()-lastTap.time<380){lastTap={};readNode();return}
 lastTap={id,time:Date.now()};pick(id)
};
space.onpointercancel=()=>{drag=null};
space.onkeydown=e=>{
 const b=e.target.closest('.node');
 if(b&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pick(b.dataset.id);if(e.key==='Enter'&&!$('editor').open)readNode();return}
 if(e.key.startsWith('Arrow')){e.preventDefault();tx+=({ArrowLeft:100,ArrowRight:-100})[e.key]||0;ty+=({ArrowUp:100,ArrowDown:-100})[e.key]||0;transform()}
};
$('locate').oninput=()=>{
 const q=$('locate').value.trim().toLowerCase();
 const matches=rows.filter(n=>(n.id+n.title+' '+n.body).toLowerCase().includes(q))
  .sort((a,b)=>Number(b.id.toLowerCase()===q)-Number(a.id.toLowerCase()===q)).slice(0,16);
 $('suggest').innerHTML=q?(matches.map(n=>'<button data-find="'+n.id+'">'+n.id+'　'+esc(n.title)+'</button>').join('')||'无匹配项'):''
};
$('suggest').onclick=e=>{
 const id=e.target.dataset.find;if(!id)return;
 $('locate').value='';$('suggest').innerHTML='';switchGraph(id,'neighbors')
};
$('locate').onkeydown=e=>{
 if(e.key==='Enter')$('suggest').querySelector('button')?.click();
 if(e.key==='Escape')$('suggest').innerHTML=''
};
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key==='k'&&!document.querySelector('dialog[open]')){
  e.preventDefault();$(document.body.classList.contains('canvas')?'locate':'search').focus()
 }
});
window.addEventListener('resize',()=>{if(document.body.classList.contains('canvas'))reset()});
