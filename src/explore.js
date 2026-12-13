function pathway(n){
 const path=[];
 while(n){
   path.unshift(n);
   n=nd(n.parent)
 }
 return path
}
function contextRows(){
 const a=nd(u.parent);
 if(u.reset)return u.bring.filter(x=>x.on).map(x=>x.text);
 if(!a)return u.sel?.text?[u.sel.text]:[];
 const chain=pathway(a);
 return [chain[0].context[0],...chain.flatMap((n,i)=>{
  const t=chain[i+1]?n.answers.find(v=>v.id===chain[i+1].parentAid):getA(n);
  return [n.title+'\n'+(t?.text||'')+(t?.extra||'')]
 })].filter(Boolean)
}
function rememberInput(){
 if(u.reset)return;
 const a=getA(nd(u.parent));if(a){a.input=u.q;a.omit=u.omit.slice()}
}
function recallInput(){
 const a=getA(nd(u.parent));u.q=a?.input||'';u.omit=a?.omit?.slice()||[]
}
function turn(d,n){
 const a=getA(n),busy=task?.node===n.id&&task.doc===db.open;
 const index=d.tray.findIndex(t=>t.aid===a.id);
 const source=d.versions.findLast(v=>v.record.items?.some(t=>t.aid===a.id));
 const picked=index!==-1,active=n.id===u.parent,more=n.answers.length>1;
 const clipped=d.tray[index]?.text||a.extract;
 const text=t=>a.complete&&clipped&&t.includes(clipped)?E(t).replace(E(clipped),()=>'<span class="excerpt">'+E(clipped)+'</span>'):E(t);
 return '<section class="turn '+(active?'current ':'')+(picked?'picked':'')+'" data-n="'+n.id+'"><div class="userline">'+
 '<button class="question" data-do="node:'+n.id+'" title="基于这次回答追问">'+E(n.title)+(n.unread?' · 新':'')+'</button></div>'+
 '<div class="answer" data-answer="'+n.id+'">'+text(a.text)+(a.extra?'<p>'+text(a.extra)+'</p>':'')+'</div>'+
 '<div class="replyActions">'+(busy?btn('stop','停止','square','outline'):!a.complete?box(a.error?'响应中断':'已停止')+(a.error?btn('checkReq:'+n.id,'检查请求'):btn('personal:'+n.id,'保存片段'))+btn('redo:'+n.id,'重试','refresh-cw'):
 (source?btn('source:'+source.n,'已写入 v'+source.n,'check','link'):'')+
 (picked&&source&&!u.tray?'':picked?btn('composeHere',(d.tray[index].on?'已选 ':'已摘 ')+String(index+1).padStart(2,'0'),'check','pickedTag'):btn('useReply:'+n.id,'摘到笔记','quote','pick').replace('<button','<button draggable="true"'))+
 ib('replyTools:'+n.id,'ellipsis','回答选项')+
 (more&&n.id===u.focus?ib('prevA','chevron-left','上次回答')+'<small>'+(n.at+1)+' / '+n.answers.length+'</small>'+ib('nextA','chevron-right','下次回答'):'')
 )+'</div></section>'
}
function explore(d){
 const n=nd(u.focus),parent=nd(u.parent),group=n?d.nodes.filter(t=>t.parent===n.parent):[];
 const rows=contextRows().filter((_,i)=>!u.omit.includes(i));
 const ancestor=nd(n?.parent);
 const back=ancestor?btn('node:'+ancestor.id,E(cut(ancestor.title===rootQ?term:ancestor.title,16)),'corner-up-left','back'):btn('questions','本稿问题','history','back');
 const children=n?d.nodes.filter(t=>t.parent===n.id):[];
 return '<aside id="explore"><div class="chatbar">'+(host?btn('noteOnly','返回笔记','chevron-left'): '<div class="hostName">DeepSeek <b>HARNESS</b></div>')+
 '<div class="grow"></div>'+btn('demo','示例会话'+icon('chevron-down',13),'','light')+
 (mobile()&&!host||u.chatOnly?btn(mobile()?'noteOnly':'showBoth','笔记'+(d.tray.length?' · '+d.tray.length:''),'book-open','link'):'')+'</div>'+
 '<div id="queryScroll"><div class="stream">'+(u.reset?'<h3>从空白再问</h3>'+note('不带之前的问答，只使用勾选的材料。')+btn('carry','只带几句 · '+rows.length,'plus','outline')+btn('blankEnd','回到原路径','undo-2'):
 '<div class="branchLine">'+back+'<div class="grow"></div>'+btn('graph',group.length+' 条分支','git-branch','light','查看分支图')+'</div>'+
 (n?group.map(x=>turn(d,x)).join('')+(children.length?'<div class="children">'+children.map(t=>btn('node:'+t.id,E(cut(t.title,18)),'corner-down-right','link')).join('')+'</div>':''):'<h3>从这里提问</h3>'+note('选文或提出一个问题，候选内容不会自动写入笔记。')))+
 '</div></div>'+(host&&!u.reset?'<div class="returnbar">'+btn('questions','问题记录','history','light')+'<div class="grow"></div>'+(n?btn('hostFollow:'+n.id,'带到 dsh 追问','corner-up-left','link'):'')+'</div></aside>':'<div class="compose">'+(!u.reset&&n&&n!==parent?btn('continue','从这次回答追问','git-branch','link'):'')+
 '<div class="composer"><div class="hrow">'+btn('context',u.reset?'已选 '+rows.length+' 条':(parent?'追问 · '+E(cut(parent.title,15)):(rows.length?'仅发送选文':'不带历史'))+(u.omit.length?' · 排除 '+u.omit.length+' 条':'')+icon('chevron-down',13),'','light','核对上下文')+
 '<div class="grow"></div>'+ib('blank','square-pen','从空白再问')+'</div>'+
 '<textarea id="prompt" rows="2" placeholder="输入问题，或选择上方回答继续追问">'+E(u.q)+'</textarea><div class="hrow">'+
 btn('questions','问题记录','history','light')+(n&&!u.reset?btn('fork','另开分支','git-branch','light'):'')+'<div class="grow"></div>'+
 (task?ib('stop','square','停止','primary'):ib('send','arrow-up','发送示例问题','primary'))+'</div></div></div></aside>')
}
function replyTools(id){
 const n=nd(id);
 modal(n.title,'<div class="menulist">'+btn('node:'+id,host?'查看这次回答':'从这里追问','git-branch')+btn('direct:'+id,'直接改写原段','pen-line')+btn('partial:'+id,'选择部分原文','quote')+btn('wholeA:'+id,'摘取整条回答','align-left')+btn('redo:'+id,'再生成一次','refresh-cw')+(host?btn('hostFollow:'+id,'带到 dsh 追问','corner-up-left'):btn('editQ:'+id,'改问，保留原问题','square-pen'))+'</div>')
}
function openQuestion(id,follow=true){
 closeFly();u.take=null;if(!nd(id))return;
 u.folded='';if(mobile())u.graph=false;
 rememberInput();
 u.panel='ask';u.focus=id;u.reset=false;u.newBlank=false;
 if(follow){u.parent=id;recallInput()}
 nd(id).unread=false;u.left=false;render();persist();
 q('[data-n="'+id+'"]')?.scrollIntoView({block:'nearest'})
}
function contextDialog(){
 modal('核对本次输入',note('只在本机使用预设回答。取消勾选即可移除这一轮，不会改变提问路径。')+
 contextRows().map((t,i)=>'<label class="checkline"><input type="checkbox" data-context="'+i+'" '+(u.omit.includes(i)?'':'checked')+'><span>'+E(t)+'</span></label>').join('')+
 box('本次提问　'+E(u.q||'尚未输入'))+note('不会附加取材区、其他分支或整篇笔记。'),btn('contextDone','完成','check','primary'),'context')
}
function simulated(query,retry){
 if(/softmax|归一|权重/i.test(query))return answer(softText,retry?'将每个分数取指数，再除以这一行指数之和。':'一行权重总和为 1，得分高的位置权重更大。');
 if(/为什么|维度|除以|缩放|平方根/.test(query)&&!query.includes('理解'))return answer(retry?'若各分量独立、均值为 0 且方差为 1，点积方差约为 dₖ。除以 √dₖ 后方差回到 1。':scaleText,'这样可以减轻 softmax 过早饱和。');
 if(/注意力|查询|多头|键矩阵|Transformer/i.test(query))return answer(expText,'多头注意力会在不同投影空间中并行执行这一步。');
 if(/概率|红球/.test(query))return answer('未观察第一抽时第二抽为红球的概率为 1/2。','若已知第一抽为红球，则剩余三球中只有一个红球，概率为 1/3。');
 if(/点积|向量/.test(query))return answer('两个同维向量的对应分量相乘后相加，就是点积。');
 return answer('这是一个本地演示问题，尚未连接模型。','可以沿此问题继续探索，或选择“为什么要缩放？”查看预设解释。')
}
function askQuestion(title,kind='ask'){
 if(task)return toast('已有回答正在生成');
 if(kind==='ask'&&!u.reset&&nd(u.parent)&&!getA(nd(u.parent)).complete)return toast('未完成的回答不能继续追问，请先重新生成');
 if(!title.trim())return $('prompt')?.focus();
 const d=current(),from=kind==='explain',regen=kind==='regen';
 if(!u.reset&&!sync())return;
 const rows=from?[u.whole?block(u.sel.bid).t:u.sel.text]:regen?nd(u.focus).context:contextRows().filter((_,i)=>!u.omit.includes(i));
 if(len(rows.join('')+title)>12000)return toast('输入过长，请移除部分上下文');
 const a=simulated((from?u.sel.text+' ':'')+title,regen);a.complete=false;
 const actual=a.text,extra=a.extra;a.text=actual.slice(0,8)+'…';a.extra='';
 let n=regen?nd(u.focus):node(title,u.reset||from?null:nd(u.parent),a,rows);
 if(regen){n.answers.push(a);n.at=n.answers.length-1}else d.nodes.push(n);
 if(!regen&&!from&&!u.reset){u.q='';rememberInput()}else if(!regen)rememberInput();if(!from)u.q='';
 if(!from){u.focus=n.id;u.reset=false;u.omit=[];u.parent=n.id}
 const work=task={doc:d.id,node:n.id,a,from};
 if(from)showExplain('wait');else {u.panel='ask';render();q('[data-n="'+n.id+'"]')?.scrollIntoView({block:'nearest'})}
 work.timer=setTimeout(()=>{
  if(task!==work||!db.logged||d.trash)return;
  task=null;
  if(fault==='stream'){fault='';a.error=true}else {a.complete=true;a.text=actual;a.extra=extra}
  if(current()!==d||(!from&&u.focus!==n.id)||(!u.panel&&!u.fly))n.unread=true;
  persist();if(current()!==d)return;
  if(from&&u.fly==='wait'&&a.complete)showExplain('answer',n);
  else{if(from&&u.fly==='wait'){closeFly();return openQuestion(n.id)}render()}
 },1100)
}
function stop(){
 if(!task)return;clearTimeout(task.timer);task.a.complete=false;const id=task.node;task=null;closeFly();if(nd(id))return openQuestion(id);persist();render()
}
function addMaterial(text,n=null,tag='手动粘贴',range=''){
 const d=current(),a=getA(n);if(!text.trim())return;
 const id=a?.id||uid();if(d.tray.some(t=>t.aid===id&&t.text===text&&t.range===range)){toast('已经放入取材区');return}
 d.tray.push({id:uid(),text,nid:n?.id||'',aid:id,title:n?.title||tag,range,condition:'',on:false});
 u.tray=true;u.chatOnly=false;u.proposalOpen=!!d.proposal?.waiting;u.hideTools=false;
 if(!block(u.dropTarget))u.dropTarget=block(u.sel?.bid)?.id||d.blocks[0].id;
 if(mobile())u.panel='';persist();render();revealTray();flight('[data-n="'+n?.id+'"] .excerpt','.material:last-child p',cut(text,18))
}
function tray(d){
 return '<section id="tray"><div class="hrow"><b>摘句</b><span class="hint">选中 '+checked().length+' / '+d.tray.length+'</span><div class="grow"></div>'+ib('manual','plus','粘贴材料')+ib('tray','chevron-down','收起取材')+'</div><div class="tlist">'+
 (d.tray.map((t,i)=>'<div class="material '+(t.on?'on':'')+'" draggable="true" data-index="'+i+'"><label class="stamp"><input aria-label="采用材料 '+(i+1)+'" type="checkbox" data-take="'+i+'" '+(t.on?'checked':'')+'><span>'+String(i+1).padStart(2,'0')+'</span></label><div><button class="link" data-do="origin:'+i+'">'+E(t.title)+(t.nid?' · 回答 '+(nd(t.nid).answers.findIndex(a=>a.id===t.aid)+1):'')+'</button><p data-use="'+i+'">'+E(t.text)+'</p>'+E(t.condition)+'</div>'+ib('editMat:'+i,'ellipsis','移动或移除摘句')+'</div>').join('')||note('在不同回答下摘取原句，或粘贴两段材料，再选出想要写入的部分。'))+'</div>'+
 '<div class="hrow trayFoot">'+(u.last?ib('undoTray','undo-2','撤销上次取舍'):'')+(mobile()&&(!host||d.tray.some(t=>t.nid))?btn('collectMore','再摘一句','plus','link'):'')+'<div class="grow"></div>'+(checked().length?btn('scope','替换整段'+icon('chevron-down',12),'','light')+btn('stitch',checked().length===1?'改写此段':'合写 '+checked().length+' 句','','primary','',d.lock):note('勾选要写进这一段的原句'))+'</div></section>'
}
function reviseTray(fn){
 const d=current();u.last=clone(d.tray);fn(d.tray);d.rev++;d.lock=false;
 if(d.proposal?.multi)d.proposal.stale='materials';persist();render()
}
function moveTray(a,b){
 if(b<0||b>=current().tray.length||a===b)return;
 reviseTray(t=>t.splice(b,0,t.splice(a,1)[0]));q('[data-take="'+b+'"]')?.focus()
}
