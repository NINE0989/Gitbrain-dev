function plan(kind,replace=false){
 const d=current(),n=nd(u.focus);
 if(!sync()||!d)return;
 if(d.proposal&&!replace){
  return modal('还有一份未完成的提案',box(E(d.proposal.text))+note('可以先回去继续编辑，或明确放弃后另建提案。'),
    btn('resume','继续审核')+btn('replacePlan:'+kind,'放弃旧提案','replace','outline'))
 }
 if(kind==='answer'&&!getA(n)?.complete)return toast('回答未完成，请换一条');
 closeFly();
 const s=u.sel,b=(kind==='tray'?block(u.dropTarget):null)||block(s?.bid)||d.blocks.at(-1),a=getA(n);
 const valid=s?.bid===b.id&&s.text&&b.t.slice(s.from,s.from+s.text.length)===s.text;
 if(kind==='tray'&&(d.lock||!checked().length))return toast('先确认取材选择');
 const items=kind==='tray'?clone(checked()):kind==='answer'?[{text:a.extract,nid:n.id,title:n.title,aid:a.id}]:[];
 u.plan={kind,items,bid:b.id,n:version(d).n,range:valid?'word':'end',sel:valid?s:null,method:kind==='manual'?'hand':'auto',rev:d.rev};
 planForm()
}
function planForm(){
 const p=u.plan,d=current(),b=block(p.bid);
 const sel=p.sel?.bid===p.bid?p.sel:null;
 const choices=[['word','原选区'],['all','整段'],['end','段后追加']].filter(([k])=>k!=='word'||sel);
 const before=p.range==='word'?sel.text:p.range==='all'?b.t:'';
 const target=p.range==='end'?E(cut(b.t,88))+'<b class="ap"> ＋ 在这里追加</b>':p.range==='word'?E(b.t.slice(0,sel.from))+'<mark class="target">'+E(before)+'</mark>'+E(b.t.slice(sel.from+before.length)):'<mark class="target">'+E(before)+'</mark>';
 const positions=d.blocks.map((x,i)=>'<option value="'+x.id+'" '+(p.bid===x.id?'selected':'')+'>第 '+(i+1)+' 段　'+E(cut(x.t,22))+'</option>').join('');
 modal('选择写入位置',
 '<label>目标段落<select id="place">'+positions+'</select></label>'+
 '<div class="segments">'+choices.map(([k,t])=>btn('range:'+k,k==='all'&&b.t===original?'整句':t,'',p.range===k?'active':'')).join('')+'</div>'+
 (p.sel?'<div class="scopeRow">选中　<mark>'+E(cut(p.sel.text,50))+'</mark></div>':'')+box((p.range==='end'?'插入点':'将替换')+'　'+target)+note(p.range==='end'?'保留原文，新增一段':'仅替换标记内的 '+len(before)+' 字，确认前正文不变')+
 '<h4>将用于草拟 · '+p.items.length+' 条材料</h4>'+
 p.items.map(t=>'<div class="send">'+E(t.condition||'')+' '+E(t.text)+'</div>').join('')+
 '<div class="segments">'+[['auto','示例草拟'],['join','按顺序拼接'],['hand','自己写']].filter(([k])=>k==='hand'||p.kind==='selection'||p.items.length).map(([k,t])=>btn('method:'+k,t,'',p.method===k?'active':'')).join('')+'</div>',
 foot('make','查看修改提案'), 'plan')
}
function make(){
 const p=u.plan,d=current(),b=block(p.bid);
 if(!b||p.n!==version(d).n||p.rev!==d.rev||dirty(d))return toast('原文或材料变化，请重新选择');
 const word=p.range==='word',after=p.range==='end',before=word?p.sel.text:after?'':b.t;
 const joined=p.items.map(x=>(x.condition?x.condition+'，':'')+x.text).join(' ');
 let text=joined||'';
 if(p.method==='auto'){
  if(p.items.length===2&&p.items.every(t=>[scaleText,softText].includes(t.text)&&!t.condition)&&p.items[0].text===scaleText&&p.items[1].text===softText)text=joint;
  if(!joined&&before.includes(term))text=before.replace(term,term+'（Scaled Dot-Product Attention）');
  if(word&&before===term&&joined)text=term+'（'+text.replace(/。$/,'')+'）'
 }
 if(p.method==='hand')text='';
 if(fault==='empty'){text='';fault=''}
 beginProposal({bid:b.id,before,from:word?p.sel.from:0,text,items:p.items,multi:p.kind==='tray',after})
}
function beginProposal(info){
 const d=current();d.proposal={id:uid(),n:version(d).n,rev:d.rev,stale:'',generated:info.text,items:[],from:0,...info};
 u.proposalOpen=true;u.chatOnly=false;u.tray=false;u.peek=false;if(mobile())u.panel='';
 closeDialog();closeFly();persist();render();
 const node=q('.patch');if(node){const paper=$('sheet');paper.scrollTo({top:Math.max(0,paper.scrollTop+node.getBoundingClientRect().top-paper.getBoundingClientRect().top-84),behavior:quiet.matches?'instant':'smooth'});if(!quiet.matches)node.animate([{opacity:.35,transform:'translateY(-10px)'},{opacity:1,transform:'none'}],glide)} if(!info.text)$('patchText')?.focus()
}
function reason(p,d=current()){
 if(!db.logged)return '请先验证身份';
 if(p.waiting)return '正在核对上次写入';
 if(!online)return '离线中，请恢复连接';
 const b=block(p.bid);
 if(!b||p.n!==version(d).n||dirty(d)||p.stale==='version'||b.t.slice(p.from,p.from+p.before.length)!==p.before)return '原文已变，未写入';
 if(p.stale==='materials'||p.multi&&d.rev!==p.rev)return '材料已变，需重新核对';
 if(!p.text.trim())return '请输入有效文字';
 if(p.text===p.before)return '与原文相同';
 if(len(words(d.blocks))-len(p.before)+len(p.text)+(p.after?2:0)>50000)return '正文超过 5 万字';
 return ''
}
function proposal(p){
 if(host&&!p.waiting&&!p.stale&&block(p.bid)&&!reason(p).startsWith('原文'))return host.revise(p);
 const r=reason(p),b=block(p.bid);
 const conflict=p.stale||!b||r.startsWith('原文')||r.startsWith('材料');
 const chosen=p.after?'确认新增一段':p.before===original?'确认替换此句':'确认写入此处';
 const status=p.waiting?btn('receipt','核对上次写入','refresh-cw','primary'):conflict?btn('realign',b?'重新核对':'重选位置','scan','primary'):
 btn('accept',chosen,'check','primary','',!!r);
 return '<section class="patch"><div class="hrow"><b>'+icon('pen-line')+' 修改提案</b><div class="grow"></div>'+btn('peek',u.peek?'查看差异':'改后读法','eye','link')+'</div>'+
 (conflict?'<div class="warn">'+E(!b?'原段已删除。不会替换其他同名文字。':r)+'<br>手改内容已保留，旧提案不能直接提交。</div>':'')+
 (u.peek&&b&&!conflict?box(E(p.after?b.t+'\n\n'+p.text:b.t.slice(0,p.from)+p.text+b.t.slice(p.from+p.before.length))):
  (p.before?'<div class="remove"><strong>−　将移除</strong><del>'+E(p.before)+'</del></div>':'')+
  '<div class="insert"><strong>＋　将加入</strong><textarea id="patchText" aria-label="修改提案文字" rows="'+Math.max(2,Math.min(8,Math.ceil(len(p.text)/24)))+'" '+(conflict||p.waiting?'readonly':'')+' placeholder="在这里写下自己的表述…">'+E(p.text)+'</textarea></div>')+
 '<div class="hrow"><small>基于 v'+p.n+' · '+p.items.length+' 条材料</small>'+ib('copyPatch','copy','复制手改文字')+btn('bind',p.bind?'已关联':'关联前提','link-2','light')+'</div>'+
 '<div id="blocker" class="hint">'+E(r)+'</div><div class="hrow wrap">'+(p.waiting?'':btn('later','稍后')+btn('reject','拒绝'))+'<div class="grow"></div>'+status+'</div></section>'
}
function confirmPatch(recovered=false){
 const d=current(),p=d.proposal;if(!p)return;
 if(p.waiting&&!recovered)return;
 if(fault==='receipt'&&!recovered){fault='';p.waiting=true;persist();render();return}
 delete p.waiting;
 if(reason(p)){render();return toast(reason(p))}
 const b=block(p.bid),i=d.blocks.indexOf(b);
 if(p.condition&&!d.links.some(l=>l.id===p.condition&&block(l.source)?.t===p.observed)){p.stale='version';render();return}
 const newB=p.after?{id:uid(),t:p.text}:b;
 if(p.after)d.blocks.splice(i+1,0,newB);else b.t=b.t.slice(0,p.from)+p.text+b.t.slice(p.from+p.before.length);
 if(p.bind&&block(p.bind))d.links.push({id:uid(),source:p.bind,target:newB.id,base:block(p.bind).t});
 if(p.condition){const l=d.links.find(l=>l.id===p.condition);l.base=p.observed}
 d.proposal=null;u.proposalOpen=false;u.tray=false;u.hideTools=true;u.sel={bid:newB.id,from:0,text:newB.t};
 if(host)host.beforeCommit(p,newB);
 append(d,'确认写入',{target:newB.id,items:p.items,generated:p.generated,hand:p.generated!==p.text,before:p.before,after:p.text});
 render();spotlight(newB.id)
}
function realign(){
 const d=current(),p=d.proposal,b=block(p.bid);
 const old=d.versions.find(v=>v.n===p.n)?.blocks.find(z=>z.id===p.bid);
 modal('重新核对提案',note('当时 v'+p.n)+box(E(old?.t))+note('当前 v'+version(d).n)+box(E(b?.t||'原段已删除，请主动选择新位置'))+note('我的提案 · 仅供参考，不会自动发给模型')+box(E(p.text))+
 btn('copyPatch','复制修改','copy')+'<select id="rebind"><option value="">请选择新位置</option>'+d.blocks.map((v,i)=>'<option value="'+v.id+'">第 '+(i+1)+' 段 · '+E(cut(v.t))+'</option>').join('')+'</select>'+
 note('重选位置后新建手写提案，旧选材不沿用。请核对是否仍含已撤下的内容。'),btn('close','返回')+btn('alignReplace','替换所选段落','replace','outline')+btn('alignAfter','段后追加','plus','primary'))
}
function historyModal(n=0,source=false){
 const d=current(),v=d.versions.find(v=>v.n===+n)||version(d),r=v.record,items=r.items||[];
 const strip='<div class="chips">'+d.versions.slice().reverse().map(x=>btn('version:'+x.n,'v'+x.n,'',x.n===v.n?'active':'')).join('')+'</div>';
 const proof='<h4>参与写作 · '+items.length+' 条</h4>'+items.map((t,i)=>'<div class="box">'+(t.nid?btn('answerOf:'+v.n+':'+i,E(t.title)+' · 回答 '+(nd(t.nid).answers.findIndex(a=>a.id===t.aid)+1),'git-branch','link'):E(t.title))+'<p>'+E(t.text)+'</p>'+(host?host.original(t):'')+'</div>').join('')+(r.hand?note('你在草拟后修改了文字。原提案为 '+E(r.generated||'空白')):'')+
 '<h4>可核查依据</h4>'+note('问题和回答说明写作过程，不能证明结论正确。'+(d.kind==='attention'?'公式可另查 <a target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/1706.03762">Attention Is All You Need §3.2.1</a>。':'暂未记录外部依据。'));
 modal((source?'为何这样写':'版本历史')+' · v'+v.n,strip+note(fmt(v.time,true)+'　'+E(v.label)+' · 本人确认')+
 (r.before?box('− '+E(r.before)+'<br>＋ '+E(r.after)):'')+
 (r.restored?btn('source:'+r.restored,'取自 v'+r.restored,'history','link'):'')+
 (source?proof:'')+'<h4>'+E(v.title)+'</h4>'+box(E(words(v.blocks)),'pre')+(!source?proof:''),
 btn('compare:'+v.n,'比较版本','columns-2')+'<div class="grow"></div>'+btn('restore:'+v.n,'恢复此版','history','outline','',v===version(d)||!!d.proposal?.waiting)+btn('close','回到正文','','primary'),'versions','big')
}
function confirmRestore(n){
 const d=current(),v=d.versions.find(v=>v.n===n);if(!v||!sync()||d.proposal?.waiting)return;
 const before=version(d);cache.restore={n,base:before.n};
 modal('确认恢复整篇？',note('当前 v'+before.n+'，将按 v'+n+' 创建 v'+(before.n+1)+'。中间版本保留，'+(d.proposal?'现有提案需重新核对。':'已拒绝的提案不会恢复。'))+
 box(E(v.title)+'\n'+E(words(v.blocks)),'pre')+note('按所选版本恢复标题、正文及当时关联。'),foot('doRestore','确认恢复',v.title===d.title&&words(v.blocks)===words(d.blocks)))
}
function compare(a,b){
 const d=current(),opts=v=>'<select id="ver'+v+'">'+d.versions.map(n=>'<option value="'+n.n+'" '+(n.n===(v==='A'?a:b)?'selected':'')+'>v'+n.n+' · '+fmt(n.time)+'</option>').join('')+'</select>';
 modal('比较版本','<div class="compare">'+[a,b].map((k,i)=>{const v=d.versions[k-1];return '<div>'+opts(i?'B':'A')+'<h4>'+E(v.title)+'</h4>'+v.blocks.map(z=>box(E(z.t),d.versions[(i?a:b)-1].blocks.some(x=>x.id===z.id&&x.t===z.t)?'':'delta')).join('')+'</div>'}).join('')+'</div>',btn('close','完成','','primary'),'compare','big')
}
function conditions(){
 const d=current(),changes=pending(d);
 modal('关联复核 · '+changes.length+' 段',note('只检查主动建立的关系。没有提醒不代表全文正确。')+
 d.links.map(l=>box('<b>'+E(block(l.target)?.t||'目标已失效')+'</b>'+note('核对时　'+E(l.base)+'<br>当前　'+E(block(l.source)?.t||'已失效'))+(changes.includes(l)?'<div class="hrow">'+btn('reviewOk:'+l.id,'仍适用')+btn('reviewPatch:'+l.id,'改写','pen-line','link')+btn('close','暂缓')+'</div>':'已核对')+btn('relink:'+l.id,'重选关联','link-2','light'))).join(''),btn('close','返回')+btn('bind','建立关联','plus','primary'))
}
function condition(){
 const d=current();modal('调整适用范围',note('当前例题')+box(E(d.blocks[0].t))+'<label>新条件<input id="cond" value="本例 dₖ = 16，原始点积分数为 16。"></label>'+
 '<label>处理方式<select id="cmode"><option value="test">仅试算</option><option value="other">另设条件，保留原例</option><option value="replace">替换原条件</option><option value="remove">撤下，手动重写原句</option></select></label>'+note('仅试算不影响正文。正式变更需在原文处确认。'),foot('tryCond','继续'))
}
