// Every record has exactly one place. Moving the camera never filters records.
const areaSource=/*AREAS*/[];
const colors={Q:'#486996',E:'#007d83',C:'#1178a4',I:'#7951ba',N:'#225fc9',D:'#ae6217',F:'#105bd7',P:'#087362',S:'#466389',K:'#6854af',R:'#b14546',T:'#a03867'};
const kindShort={Q:'研究问题',E:'研究证据',C:'竞品走查',I:'推论',N:'需求假设',D:'设计构想',F:'功能规格',P:'界面状态',T:'验证',R:'评审与风险',S:'工程约束',K:'组件约束'};
const iconPaths={menu:'M3 4H21V20H3Z M9 4V20',search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10 M15 15L21 21',plus:'M5 12H19 M12 5V19',minus:'M5 12H19',fit:'M9 4H4V9 M15 4H20V9 M4 15V20H9 M20 15V20H15',toggleMini:'M3 5H21V19H3Z M12 12H18V16H12Z',close:'M6 6L18 18 M6 18L18 6',back:'M20 12H4L11 5 M4 12L11 19',book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',grid:'M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z',play:'M5 3L20 12L5 21Z',layers:'M12 3L22 8L12 13L2 8Z M2 12L12 17L22 12 M2 16L12 21L22 16',arrow:'M4 12H20L13 5 M20 12L13 19',check:'M4 12L9 17L20 6'};
function icon(key,size=17){return '<svg class="ico" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+iconPaths[key]+'"/></svg>'}
for(const key of ['menu','minus','plus','fit','toggleMini','close','back'])$(key).insertAdjacentHTML('afterbegin',icon(key));
$('pickBox').insertAdjacentHTML('afterbegin',icon('search'));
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
 F07:'默认只勾选这次要写的句子。是否值得另设备用区，留给跨日取回任务验证。',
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

Object.assign(aliases,{
 E81:'收集更多，整理就更好？',C12:'Canvas Chat 已能跨支取材',E28:'备选太多，反而难以选择',I81:'撤下材料，保留原问题',I26:'一条够用，何必先整理？',I73:'让选择可以反悔',N02:'分开探索，有选择地合写',N09:'只想对比，未必需要合并',D87:'要不要做跨支取材？',D44:'复制原话，手动补来源',D45:'一条回答，直接改写',D46:'再选一句，展开取材区',D47:'先自己写，事后补出处',I22:'追问沿路径，写回另选材',F06:'从同一解释分别追问',F07:'比较摘句，决定用哪条',F08:'指定原文，预览提案',F09:'修改、拒绝或确认写入',P06:'两条追问，独立上下文',P07:'已选两句，核对发送范围',P08:'选词、整句或段后追加',P09:'在原文旁审核增删',T11:'对照 · 单答与跨支合写',E01:'原案希望回答写回哪里？',D00:'开题原案逐页对照',S06:'20 项功能与原案的关系',D82:'试读一篇 Transformer 笔记',D83:'本轮先验证什么？',S01:'功能架构与用户路径'
});
Object.assign(summaries,{
 C12:'选一句可以只摘录，也能继续问。多选合入上下文已有先例。',
 E81:'推荐组收录更多段落，两组整理动作未见显著差异。',
 E28:'14 位职业作者参与，部分人认为同时出现 40 个回答太多。',
 I81:'放弃这次合写，不应丢失当初帮助理解的回答。',
 I26:'只想改一句，先建材料清单可能比直接复制更费力。',
 I73:'先看差别，允许标为暂缓，避免把第一条答案当最终结论。',
 N09:'比较两个解释、合成一句、隔天找回来源，是三种任务。',
 D87:'保留单条直达。只有第二次主动选材，才值得展开比较。',
 D44:'沿用当前工具。把第一次复制和隔天找回的成本一起算。',
 D45:'浮窗直接提出修改，允许只读、拒绝与手写。',
 D46:'只将明确采用的两句送入草拟。撤销选材时保留手改。',
 D47:'先写自己的解释，再把旧回答作为参考。单独标记事后补充。',
 F06:'切换兄弟问题不改变已选父链。重新生成保留旧答次。',
 F08:'解释时给整段看，写回仍只改选词。扩大范围要再确认。',
 F09:'核对增删，手动编辑。确认前保留原文，冲突时停止写入。'
});
Object.assign(labels,{E81:'Synergi · 12 人',C12:'官方指南',E28:'Luminate · 14 人',E27:'27 人 · 阅读',E84:'22 人 · 原文反馈',E85:'129 份作答',D44:'现有替代',D45:'首选短路径',D46:'增量待验证',D47:'平行方案',D87:'取舍建议',T11:'未实测',E87:'自述 · 1 例',E88:'旧评价 · 2 例',T14:'拟议对照',T13:'11 条走查'});
const areaHues=['#396dd0','#137d90','#5868a0','#057a79','#2369dc','#a86127','#7857af','#af4b69','#177e75','#5678a6','#6c55a5','#a34765'];
const W=248,H=137,dx=306,dy=168,space=$('space'),mobile=()=>innerWidth<=780;
const areas=[],pos={},down=new Map(rows.map(n=>[n.id,[]])),relations=[];
for(const n of rows){
 for(const source of n.refs){down.get(source).push(n.id);relations.push({a:source,b:n.id,type:'proof'})}
 for(const edge of n.routes)relations.push({a:n.id,b:edge.to,type:'route',label:edge.label})
}
let selected='F07', pinned='', linkFrom='',filter='all', historyStack=[], hover='',drag=null, area=-1;
let scale=1,tx=0,ty=0,worldWidth=0,worldHeight=0,notesEdges=[],highlight=null,rootView=null;
const incomingRoutes=new Map(rows.map(n=>[n.id,[]]));
for(const n of rows)for(const r of n.routes)incomingRoutes.get(r.to).push(n.id);
function counts(n){
 if(filter==='route')return n.routes.length?'转入 '+incomingRoutes.get(n.id).length+'　转出 '+n.routes.length:'无界面转场';
 return '依据 '+n.refs.length+'　影响 '+down.get(n.id).length
}
const pad=i=>String(i+1).padStart(2,'0');
const color=id=>colors[id[0]];
const short=id=>aliases[id]||byId.get(id).title.replace(/^(P\d|实验)　/,'');
const originOf=id=>byId.get('S06').body.split('\n').find(l=>l.startsWith('|'+id+'|'))?.split('|');
function state(n){
 if(labels[n.id])return labels[n.id];
 if(n.routes.length)return n.routes.length+' 个去向';
 if(n.id[0]==='F')return n.title.split('　')[0]+' · '+originOf(n.id)[2].split(' · ')[0];
 if(n.id[0]==='E'||n.id[0]==='C')return (n.body.match(/\]\(https:\/\//g)||[]).length+' 个出处';
 return ({Q:'待研究',D:'候选',N:'待验证',I:'推论',S:'约束',R:'需复核',T:'待执行',K:'拟议规范'})[n.id[0]]
}
function plain(n){
 const text=n.body.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/^(场景与入口|画面)　/,'').replace(/\n/g,' ');
 return summaries[n.id]||text.slice(0,74)
}
function initBoard(){
 let headings='',background='',cards='',axis='';
 const rowHeights=[0,1,2,3].map(k=>Math.max(...areaSource.slice(k*3,k*3+3).flatMap(arr=>arr.slice(2).map(s=>s.split(' ').length)))*dy+214);
 areaSource.forEach(([name,title,...cols],i)=>{
  const gx=i%3,gy=Math.floor(i/3), x=90+gx*(7*dx+150),y=110+rowHeights.slice(0,gy).reduce((a,b)=>a+b,0);
  const depth=Math.max(...cols.map(c=>c.split(' ').length)), w=(cols.length-1)*dx+W,h=(depth-1)*dy+H;
  const ids=cols.join(' ').split(' '),region={name,title,x,y,w,h,ids,cols};
  areas.push(region);
  worldWidth=Math.max(worldWidth,x+w+90);worldHeight=Math.max(worldHeight,y+h+150);
  background+='<div class="region" style="left:'+(x-26)+'px;top:'+(y-21)+'px;width:'+(w+52)+'px;height:'+(h+105)+'px"><h3>'+pad(i)+'　'+name+'　/　'+title+'</h3></div>';
  axis+='<button data-area="'+i+'">'+pad(i)+' '+name+'</button>';
  cols.forEach((col,c)=>{
    const list=col.split(' '),left=x+c*dx,types=[...new Set(list.map(id=>id[0]))];
    const heading=types.length>2?'关联判断':types.map(k=>kindShort[k]).join(' / ');
    headings+='<div class="lane" style="left:'+left+'px;top:'+y+'px;--c:'+color(list[0])+'"><i></i>'+heading+'<b>'+list.length+'</b></div>';
    list.forEach((id,j)=>{
      const n=byId.get(id),top=y+54+(j+((i===4?4:depth)-Math.min(i===4?4:depth,list.length))/2)*dy;
      pos[id]={x:left,y:top,homeX:left,homeY:top,i,c};
      cards+='<button class="node" data-id="'+id+'" aria-label="'+esc(id+' '+n.title)+'" aria-expanded="false" style="left:'+left+'px;top:'+top+'px;--c:'+color(id)+'"><small>'+kindShort[id[0]]+'<span>'+id+'</span></small><strong>'+esc(short(id))+'</strong><span class="clip">'+esc(plain(n))+'</span><span class="meta"><span>'+counts(n)+'</span><em>'+esc(state(n))+'</em></span></button>'
    })
  })
 });
 $('regions').innerHTML=background+headings;$('cards').innerHTML=cards;$('atlasLabels').innerHTML=axis;
 for(const b of $('cards').children){
   pos[b.dataset.id].el=b;
   pos[b.dataset.id].counts=b.querySelector('.meta span')
 }
 for(const b of $('cards').children)pos[b.dataset.id].long=b.querySelector('strong').offsetHeight>30;
 for(const b of $('cards').children)if(pos[b.dataset.id].long)b.classList.add('long');
 $('side').innerHTML='<div class="caption">研究分区 <small>'+areas.length+'</small></div>'+areas.map((a,i)=>'<button data-area="'+i+'"><b>'+pad(i)+'</b>'+a.name+'<small>'+a.ids.length+'</small></button>').join('')+
 '<div class="caption">评审入口</div>'+[['D00','book','开题原案'],['C01','grid','竞品矩阵'],['D82','play','笔记演示'],['S06','layers','功能出处'],['T13','check','原型走查']].map(([id,ico,label],i)=>'<button class="shortcut '+(i===4?'hot':'')+'" data-go="'+id+'">'+icon(ico,16)+label+'</button>').join('');
 $('mini').innerHTML='<svg viewBox="0 0 '+worldWidth+' '+worldHeight+'" preserveAspectRatio="none">'+areas.map((a,i)=>'<rect x="'+(a.x-25)+'" y="'+(a.y-40)+'" width="'+(a.w+50)+'" height="'+(a.h+150)+'" fill="'+areaHues[i]+'" opacity=".12"/>').join('')+rows.map(({id})=>'<rect id="mini'+id+'" x="'+pos[id].x+'" y="'+pos[id].y+'" width="'+W+'" height="'+H+'" fill="'+color(id)+'" opacity=".62"/>').join('')+'<rect class="viewport" id="lens"/></svg>';
 $('stats').innerHTML=rows.length+' 节点 <span> · '+relations.filter(e=>e.type==='proof').length+' 推导 · '+relations.filter(e=>e.type==='route').length+' 转场</span>';
}
// Keep derivation arrows distinct from repeatable user actions. Long lines use the margin between lanes.
function curve(a,b){
 const p=pos[a],q=pos[b], x=p.x+W,y=p.y+H/2,u=q.x,v=q.y+H/2,gap=u-x;
 if(p.i===q.i&&q.c===p.c+1&&gap>0||gap>0&&gap<180){
  const d=Math.max(21,gap*.53);
  return 'M'+x+' '+y+' C'+(x+d)+' '+y+' '+(u-d)+' '+v+' '+u+' '+v;
 }
 const mid=p.i===q.i?p.y+(v>=y?H+15:-15):areas[p.i].y+areas[p.i].h+105;
 const l=x+22,r=u-22;
 return 'M'+x+' '+y+' Q'+l+' '+y+' '+l+' '+(y+Math.sign(mid-y)*14)+' V'+mid+' H'+r+' V'+(v+Math.sign(mid-v)*12)+' Q'+r+' '+v+' '+u+' '+v;
}
function descendants(from,reverse){
 const found=new Set([from]);
 for(const id of found)for(const to of reverse?byId.get(id).refs:down.get(id))found.add(to);
 return found
}
// Bound raster work to the viewport even when hundreds of links cross the board.
let wireList=[],countMode='all';
function drawWires(){
 const el=$('wires'),w=space.clientWidth,h=space.clientHeight,dpr=Math.min(devicePixelRatio,2);
 if(!w||!h)return;
 if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){
  el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);el.style.width=w+'px';el.style.height=h+'px'
 }
 const ctx=el.getContext('2d');
 ctx.resetTransform();ctx.clearRect(0,0,el.width,el.height);
 ctx.setTransform(scale*dpr,0,0,scale*dpr,tx*dpr,ty*dpr);
 ctx.lineJoin='round';
 for(const e of wireList){
   const {x,y,path,arrow,width,ink,opacity,route,proposal,local,hot}=e;
   if(!local&&!hot&&!proposal&&scale>.5){
     const a=pos[e.a],b=pos[e.b];
     if((a.x*scale+tx < -W*scale||a.x*scale+tx>w)&&(b.x*scale+tx < -W*scale||b.x*scale+tx>w))continue
   }
   ctx.globalAlpha=opacity;ctx.strokeStyle=ink;ctx.lineWidth=width;
   ctx.setLineDash(route?[8,5]:proposal?[2,4]:[]);ctx.stroke(path);
   if(arrow&&scale>.35){
     ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(x-16,y-4);ctx.lineTo(x-7,y);ctx.lineTo(x-16,y+4);ctx.fill()
   }
 }
}
function edges(){
 const chain=filter==='anc'||filter==='desc'?descendants(selected,filter==='anc'):null;
 const active=hover||selected;
 const base=[],lit=[];
 for(const e of relations.concat(notesEdges)){
  const {a,b,type}=e,route=type==='route',proposal=type==='note';
  const hot=chain?!route&&chain.has(a)&&chain.has(b):(a===active||b===active);
  if(!proposal&&(filter==='route'&&!route||filter==='trace'&&route||chain&&route))continue;
  const local=pos[a].i===pos[b].i,adjacent=local&&pos[b].c-pos[a].c===1;
  const opacity=proposal?1:hot?(local?.95:.6):chain?.035:adjacent?.66:local?.16:.017;
  const ink=proposal?'#da6b11':route?'#078778':color(a);
  const d=curve(a,b);
  if(e.d!==d){e.d=d;e.path=new Path2D(d)}
  const target=pos[b];
  const item={a,b,ink,opacity,route,proposal,path:e.path,arrow:hot||adjacent||proposal,width:hot?2.6:adjacent?1.9:1.15,
    x:target.x,y:target.y+H/2,local,hot};
  (hot||proposal?lit:base).push(item)
 }
 wireList=base.concat(lit);drawWires();
 for(const n of rows){
   const b=pos[n.id].el;
   if(countMode!==filter)pos[n.id].counts.textContent=counts(n);
   b.classList.toggle('hot',n.id===selected);
   b.classList.toggle('mark',n.id===pinned);
   b.style.opacity=chain&&!chain.has(n.id)?.44:1;
   b.setAttribute('aria-expanded',String((n.id===selected&&!$('detail').hidden)||n.id===pinned))
 }
 countMode=filter;
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===filter));
 for(const k of ['anc','desc'])$(k).classList.toggle('active',filter===k);
 $('linkBtn').classList.toggle('active',!!linkFrom)
}
function setArea(i){
 if(i===area)return;
 area=i;$('areaTitle').textContent=areas[i].title;$('areaNum').textContent=pad(i);
 document.querySelectorAll('#side [data-area]').forEach(b=>b.classList.toggle('active',+b.dataset.area===i))
}
function transform(){
 const w=space.clientWidth,h=space.clientHeight;
 const dot=Math.max(10,21*scale);
 $('surface').style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
 space.style.backgroundSize=dot+'px '+dot+'px';space.style.backgroundPosition=tx+'px '+ty+'px';
 $('regions').style.transform=$('surface').style.transform;
 drawWires();
 $('zoom').textContent=Math.round(scale*100)+'%';
 space.classList.toggle('middle',scale<.70);space.classList.toggle('far',scale<.61);
 const atlas=scale<.255;space.classList.toggle('atlas',atlas);
 const lens=$('lens');for(const [k,v] of Object.entries({x:-tx/scale,y:-ty/scale,width:w/scale,height:h/scale}))lens.setAttribute(k,v);
 let nearest=0,best=Infinity;
 areas.forEach((a,i)=>{
  const x=tx+(a.x+a.w/2)*scale,y=ty+(a.y+a.h/2)*scale;
  const dist=Math.max(0,Math.abs(x-w/2)-a.w*scale/2)**2+Math.max(0,Math.abs(y-h/2)-a.h*scale/2)**2;
  if(dist<best){best=dist;nearest=i}
  if(atlas){const tag=$('atlasLabels').children[i];tag.style.left=x+'px';tag.style.top=y+'px';tag.style.fontSize=Math.max(10,Math.min(15,105*scale))+'px';tag.style.padding=scale<.074?'3px':'5px 9px'}
 });
 if(!atlas)setArea(nearest);else{$('areaTitle').textContent='全图 · 点击分区放大';$('areaNum').textContent='12';area=-1}
}
function zoom(f,x=space.clientWidth/2,y=space.clientHeight/2){
 const next=Math.max(.035,Math.min(1.9,scale*f));
 tx=x-(x-tx)*next/scale;ty=y-(y-ty)*next/scale;scale=next;transform()
}
function recenter(id,force=false){
 const p=pos[id],w=space.clientWidth,h=space.clientHeight;
 if(force||scale<.59||tx+p.x*scale<8||tx+(p.x+W)*scale>w-8||ty+p.y*scale<5||ty+(p.y+H)*scale>h-5){
  if(scale<.59||scale*W>w-10||scale*H>h-10)scale=Math.max(.27,Math.min(.94,(w-16)/W,(h-12)/H));
  tx=w/2-(p.x+W/2)*scale;ty=h/2-(p.y+H/2)*scale
 }
 transform()
}
function gotoRegion(i){
 if(mobile())$('side').classList.add('hide');
 closeDetail(false);filter='all';linkFrom='';
 const a=areas[i],w=space.clientWidth,h=space.clientHeight;
 const num=Math.min(a.cols.length,w>1320?6:w>1040?5:w>825?4:w>630?3:w>440?2:1);
 scale=Math.min(1.04,(w-38)/(dx*(num-1)+W));
 if(i===4&&num>=4)scale=Math.min(scale,Math.max(.71,(h-24)/(4*dy+48)));
 const start=i===4?Math.max(0,5-num):0;
 tx=(w-((num-1)*dx+W)*scale)/2-(a.x+start*dx)*scale;
 ty=19-a.y*scale;
 selected=i===4?'F07':a.ids[0];
 transform();setArea(i);edges()
}
function atlas(){
 closeDetail(false);filter='all';linkFrom='';edges();
 const w=space.clientWidth,h=space.clientHeight;scale=Math.min((w-24)/worldWidth,(h-24)/worldHeight);
 tx=(w-worldWidth*scale)/2;ty=(h-worldHeight*scale)/2;transform()
}
function camera(){return {tx,ty,scale,selected,filter,scroll:$('info').scrollTop}}
function restore(cam){({tx,ty,scale,selected,filter}=cam);transform();edges()}
function moveCard(id,x,y){
 const p=pos[id];p.x=x;p.y=y;p.el.style.left=x+'px';p.el.style.top=y+'px';
 $('mini'+id).setAttribute('x',x);$('mini'+id).setAttribute('y',y)
}
function reset(){
 for(const [id,p] of Object.entries(pos))moveCard(id,p.homeX,p.homeY);
 gotoRegion(4)
}
function refreshNotes(){
 notesEdges=notes.filter(r=>r.action==='关联').map(r=>({a:r.reason,b:r.item,type:'note'}));
 for(const n of rows){
   const count=notes.filter(r=>r.item===n.id).length;
   pos[n.id].el.querySelector('small span').textContent=(count?'● '+count+'　':'')+n.id
 }
 renderNotes();edges()
}
function chooseMode(mode){
 filter=mode===filter?'all':mode;
 if(filter==='route'&&!byId.get(selected).routes.length){
   const local=areas[area]?.ids.filter(id=>byId.get(id).routes.length)??[];
   const match=local.find(id=>down.get(selected).includes(id))||local[0];
   if(match){openNode(match);toast('虚线表示界面转场。已定位本区的 '+match+'。')}
   else {filter='all';toast('本区没有界面转场。请选择功能或界面节点。')}
 }
 edges();
 if(filter==='desc'||filter==='anc')toast(selected+' · '+(filter==='anc'?'上游依据':'下游影响')+' '+(descendants(selected,filter==='anc').size-1)+' 个节点，再点还原')
}
function panToMini(e){
 const rect=$('mini').getBoundingClientRect();
 const u=(e.clientX-rect.left)/rect.width,v=(e.clientY-rect.top)/rect.height;
 if(scale<.4)scale=.85;
 tx=space.clientWidth/2-u*worldWidth*scale;ty=space.clientHeight/2-v*worldHeight*scale;transform()
}
let touches=new Map(),pinch,animating=false;
function dragEdges(){
 if(animating)return;animating=true;
 requestAnimationFrame(()=>{animating=false;edges()})
}
function bindCanvas(){
 $('menu').onclick=()=>{
   if($('app').classList.contains('inspect')&&(innerWidth<=1040||$('detail').matches('.wide,.paired'))){
     $('side').classList.toggle('overlay');$('side').classList.toggle('hide',!$('side').classList.contains('overlay'))
   }else $('side').classList.toggle('hide');
   if($('detail').hidden)transform();else recenter(selected)
 };
 $('mini').onpointerdown=e=>{$('mini').setPointerCapture(e.pointerId);panToMini(e)};
 $('mini').onpointermove=e=>{if($('mini').hasPointerCapture(e.pointerId))panToMini(e)};
 $('toggleMini').onclick=()=>{
   const show=!$('mini').getClientRects().length;
   $('mini').hidden=!show;$('mini').classList.toggle('manual',show)
 };
 $('plus').onclick=()=>zoom(1.19);$('minus').onclick=()=>zoom(1/1.19);$('zoom').onclick=()=>zoom(1/scale);
 $('fit').onclick=atlas;$('reset').onclick=reset;
 $('linkBtn').onclick=beginLink;
 for(const name of ['anc','desc'])$(name).onclick=()=>chooseMode(name);
 $('modes').onclick=e=>{if(e.target.dataset.mode)chooseMode(e.target.dataset.mode)};
 for(const id of ['atlasLabels','side'])$(id).addEventListener('click',e=>{
  const btn=e.target.closest('[data-area]');if(!btn)return;
  const i=+btn.dataset.area;
  $('side').classList.remove('overlay');
  if(linkFrom){const origin=linkFrom;gotoRegion(i);linkFrom=origin;selected=origin;edges()}
  else if(pinned){const a=areas[i];scale=.8;tx=20-a.x*scale;ty=24-a.y*scale;transform();if(mobile())$('side').classList.add('hide')}
  else gotoRegion(i)
 });
 space.onwheel=e=>{
   e.preventDefault();const r=space.getBoundingClientRect();
   if(e.shiftKey){tx-=e.deltaY||e.deltaX;transform()}
   else zoom(Math.exp(-Math.max(-180,Math.min(180,e.deltaY))*.00165),e.clientX-r.left,e.clientY-r.top)
 };
 space.onpointerdown=e=>{
  if(e.button!==0||e.target.closest('#mini,#atlasLabels'))return;
  $('side').classList.remove('overlay');
  if(mobile())$('side').classList.add('hide');
  const b=e.target.closest('.node'),id=b?.dataset.id;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  space.setPointerCapture(e.pointerId);
  if(touches.size===2){drag=null;const [p,q]=[...touches.values()];pinch=Math.hypot(p.x-q.x,p.y-q.y);return}
  drag={id,origin:id?{x:pos[id].x,y:pos[id].y}:{x:tx,y:ty},x:e.clientX,y:e.clientY,moved:false,pointer:e.pointerId}
 };
 space.onpointermove=e=>{
  if(!touches.has(e.pointerId))return;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size===2){
    const [p,q]=[...touches.values()],d=Math.hypot(p.x-q.x,p.y-q.y),r=space.getBoundingClientRect();
    if(pinch&&d)zoom(d/pinch,(p.x+q.x)/2-r.left,(p.y+q.y)/2-r.top);pinch=d;return
  }
  if(!drag||drag.pointer!==e.pointerId)return;
  const mx=e.clientX-drag.x,my=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(mx,my)<5)return;
  drag.moved=true;
  if(drag.id){
    moveCard(drag.id,drag.origin.x+mx/scale,drag.origin.y+my/scale);dragEdges()
  }else{tx=drag.origin.x+mx;ty=drag.origin.y+my;transform()}
 };
 space.onpointerup=e=>{
  touches.delete(e.pointerId);if(!drag||drag.pointer!==e.pointerId)return;
  const {id,moved}=drag;drag=null;
  if(moved||!id)return;
  if(scale<.255){gotoRegion(pos[id].i);return}
  if(id===selected&&!$('detail').hidden&&!linkFrom)closeDetail();else openNode(id)
 };
 space.onpointercancel=e=>{touches.delete(e.pointerId);drag=null};
 // Native keyboard and assistive technology clicks have no pointer sequence.
 $('cards').onclick=e=>{const b=e.target.closest('button');if(b&&e.detail===0)openNode(b.dataset.id)};
 $('cards').onfocusin=e=>{const id=e.target.dataset.id;if(id&&e.target.matches(':focus-visible'))recenter(id)};
 space.onkeydown=e=>{
  if(e.key.startsWith('Arrow')){e.preventDefault();tx+=({ArrowLeft:100,ArrowRight:-100})[e.key]||0;ty+=({ArrowUp:100,ArrowDown:-100})[e.key]||0;transform()}
 };
 $('locate').oninput=()=>{
  const q=$('locate').value.trim().toLowerCase();
  const matches=rows.filter(n=>(n.id+' '+n.title+' '+short(n.id)+' '+n.body).toLowerCase().includes(q))
    .sort((a,b)=>Number(b.id.toLowerCase()===q)-Number(a.id.toLowerCase()===q));
  $('suggest').innerHTML=q?(matches.map(n=>'<button data-find="'+n.id+'"><b style="color:'+color(n.id)+'">'+n.id+'</b>　'+esc(n.title)+'</button>').join('')||'没有找到相关节点'):''
 };
 $('suggest').onclick=e=>{
  const id=e.target.closest('button')?.dataset.find;if(!id)return;
  $('locate').value='';$('suggest').innerHTML='';$('locate').blur();openNode(id)
 };
 $('locate').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('suggest').querySelector('button')?.click()};
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#pickBox'))$('suggest').innerHTML=''});
 document.addEventListener('keydown',e=>{
   if(document.querySelector('dialog[open]'))return;
   if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();$('locate').focus();$('locate').select()}
   if(e.key==='Escape'&&!e.isComposing){
    if($('suggest').innerHTML){$('suggest').innerHTML='';return}
    if(linkFrom){linkFrom='';edges();return}
    if(!$('detail').hidden)closeDetail();else if(filter!=='all')chooseMode('all')
   }
 });
 const hint=$('locate').placeholder;
 function adapt(){
   $('locate').placeholder=mobile()?'搜索':hint;
   $('wide').textContent=$('detail').classList.contains('wide')?'还原':mobile()?'展开':'加宽'
 }
 adapt();
 let width=innerWidth;
 window.addEventListener('resize',()=>{
  adapt();
  if(mobile())$('side').classList.add('hide');
  const changed=width!==innerWidth;width=innerWidth;
  if(!$('detail').hidden)recenter(selected,true);
  else if(changed&&area===-1)atlas();
  else if(changed&&!linkFrom)recenter(selected,true);
  else transform()
 })
}
function start(){
 if(mobile())$('side').classList.add('hide');
 const id=location.hash.slice(1);
 initBoard();bindCanvas();gotoRegion(4);refreshNotes();
 if(byId.has(id))openNode(id,true)
}
