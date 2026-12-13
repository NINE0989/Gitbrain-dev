function act(cmd){
 const [k,v,w]=cmd.split(':'),i=Number(v),d=current(),n=nd(u.focus),a=getA(n),p=d?.proposal,x=db.docs.find(y=>y.id===v)||d;
 if(!db.logged&&k!=='login')return;
 if(host&&host.act(k,v,w))return;
 switch(k){
 case 'close':return closeDialog();
 case 'left':u.left=!u.left;if(mobile()&&u.left)u.panel='';break;
 case 'doc':return switchTo(x);
 case 'search':return listModal();
 case 'settings':return settings();
 case 'login':db.logged=true;persist();break;
 case 'logout':if(d&&dirty(d))return modal('有 1 份未同步修改',note('可先下载草稿后退出，或继续同步。'),btn('sync','继续同步')+btn('exitDraft','另存后退出','','primary'));return exit();
 case 'exitDraft':download('未同步草稿.txt',d.title+'\n'+words(d.blocks));return exit();
 case 'new':return newDoc();
 case 'newPreview':{const o=validateText();if(o)$('np').innerHTML=box(E(o.title||'未命名笔记')+'\n\n'+E(o.text),'pre');return}
 case 'newMenu':return modal('添加笔记','<div class="menulist">'+btn('new','空白或粘贴原文','file-plus-2')+btn('newBlank','从空白再问','git-branch')+btn('upload','导入私有包','upload')+btn('sample:fresh','打开示例笔记','book-open')+'</div>');
 case 'newBlank':if(!d){const book=createDoc('未命名笔记','');db.docs.unshift(book);switchTo(book)}u.newBlank=true;return act('blank');
 case 'create':{const val=validateText();if(!val)return;const book=createDoc(val.title,val.text);db.docs.unshift(book);return switchTo(book)}
 case 'upload':return $('upload').click();
 case 'import':db.docs.unshift(cache.import);switchTo(cache.import);cache.import=null;return;
 case 'docMenu':return docMenu(x);
 case 'duplicate':{const book=createDoc(x.title+' · 副本',words(x.blocks));db.docs.unshift(book);return switchTo(book)}
 case 'star':d.star=!d.star;break;
 case 'rename':return modal('重命名笔记','<input id="rename" autofocus value="'+E(x.title)+'">',foot('named:'+x.id,'保存'));
 case 'named':{const t=$('rename').value.trim()||'未命名笔记';if(len(t)>100)return toast('标题最多 100 字');x.title=t;closeDialog();if(x===d)sync();else append(x,'更改标题');break}
 case 'delete':return modal('移入回收站？',box(E(x.title))+note('正文、提案与版本一起移入，保留至 '+fmt(Date.now()+30*864e5,true))+(dirty(x)?note('未同步修改将随笔记保留。'):''),foot('bin:'+x.id,'移入回收站',!!x.proposal?.waiting));
 case 'bin':if(task?.doc===x.id)stop();x.trash=Date.now();cache={};if(x===d)switchTo(db.docs.find(y=>!y.trash));else {closeDialog();render();persist()}return toast('已移入回收站','undoDelete:'+x.id,'撤销');
 case 'trash':return trash();
 case 'undoDelete':if(!x?.trash)return;x.trash=0;if(x.proposal)x.proposal.stale='version';return switchTo(x);
 case 'purge':return modal('永久删除这份笔记？',note('历史和提案也将删除，无法恢复。输入标题「'+E(x.title)+'」确认。')+'<input id="confirmName">',foot('purgeNow:'+x.id,'永久删除'));
 case 'purgeNow':if(!x?.trash||$('confirmName').value!==x.title)return toast('标题不一致');db.docs=db.docs.filter(y=>y!==x);persist();render();return trash();
 case 'sync':return modal('保存状态',box(syncLabel())+note('演示使用本地版本模拟同步，不连接服务器。'+(storage?'数据仅留在当前浏览器。':'本次修改尚未持久保存，请下载。')),btn('rawDraft','复制草稿','copy')+btn('offline',online?'模拟离线':'恢复连接')+btn('syncNow','立即保存','save','primary'));
 case 'rawDraft':return copyText('未确认草稿\n'+words(d.blocks));
 case 'syncNow':closeDialog();return sync();
 case 'offline':online=!online;closeDialog();if(online)sync();toast(online?'已恢复连接':'离线 · 可以继续编辑本机稿');break;
 case 'ask':closeFly();u.hideTools=false;u.panel=u.panel?'':'ask';if(compact())u.left=false;if(mobile())u.tray=false;break;
 case 'readMode':case 'branchMode':{
  closeFly();u.graph=false;u.left=false;u.panel=k==='branchMode'?'ask':'';u.hideTools=false;u.tray=false;break
 }
 case 'graph':closeDialog();closeFly();u.graph=!u.graph;u.chatOnly=false;if(mobile()&&u.graph)u.panel='';break;
 case 'drafts':return drafts(version(d).n!==d.alt.base);
 case 'altTitle':return copyText(d.alt.title);
 case 'menu':return docMenu(d);
 case 'noteOnly':u.chatOnly=false;u.panel='';break;
 case 'chatOnly':u.chatOnly=!u.chatOnly;u.panel='ask';u.graph=false;break;
 case 'direct':case 'partial':case 'redo':case 'editQ':
  closeDialog();u.focus=v;
  return act(({direct:'plan:answer',partial:'collect',redo:'regen',editQ:'renameQ'})[k]);
 case 'wholeA':{closeDialog();const item=nd(v),reply=getA(item);return addMaterial([reply.text,reply.extra].filter(Boolean).join('\n'),item)}
 case 'useReply':return grab(v);
 case 'replyTools':return replyTools(v);
 case 'composeHere':u.chatOnly=false;if(!p?.waiting)u.proposalOpen=false;u.tray=true;if(mobile())u.panel='';render();return revealTray();
 case 'showBoth':u.panel='ask';u.chatOnly=false;u.hideTools=false;break;
 case 'hostFollow':return hostPrompt([getA(nd(v)).text,getA(nd(v)).extra].join('\n'));
 case 'doHostPrompt':return insertPrompt();
 case 'takeToHost':return takeToHost();
 case 'clipHere':return clipHere();
 case 'stitch':return stitch();
 case 'hostReview':return reviewHost();
 case 'editMat':return modal('整理摘句',box(E(d.tray[i].text))+'<div class="menulist">'+btn('up:'+i,'上移','arrow-up','','',i===0)+btn('down:'+i,'下移','arrow-down','','',i===d.tray.length-1)+btn('drop:'+i,'移出候选','x','danger')+'</div>');
 case 'collectMore':u.tray=true;u.panel='ask';break;
 case 'scope':return modal('选择改写范围',note('只用勾选的摘句。默认整段，原文将在确认后才改变。')+'<div class="menulist">'+btn('plan:tray','选择原词、整段或段后','pen-line')+btn('previewMat','逐句检查材料','eye')+(checked().length===2?btn('mutex','两句有分歧','split'):'')+'</div>');
 case 'minus':u.zoom=Math.max(.45,u.zoom-.1);break;
 case 'plus':u.zoom=Math.min(1.6,u.zoom+.1);break;
 case 'tall':u.height=u.height===210?300:u.height===300?148:210;break;
 case 'art':u.hideArt=!u.hideArt;break;
 case 'figureInfo':return showFigure();
 case 'dim':return changeDimension(i);
 case 'addBlock':{const b={id:uid(),t:''};d.blocks.splice(v?d.blocks.indexOf(block(v))+1:d.blocks.length,0,b);closeFly();render();schedule();spotlight(b.id);return focusEdit(b.id,0)}
 case 'selectBlock':u.sel={bid:v,text:block(v).t,from:0};return selectFly(true);
 case 'dropBlock':closeFly();u.tray=false;u.dropTarget='';if(d.blocks.length===1)d.blocks[0].t='';else d.blocks=d.blocks.filter(z=>z.id!==u.sel.bid);u.sel=null;schedule();break;
 case 'explain':u.whole=false;return showExplain();
 case 'clearSel':{u.showMark=false;u.hideTools=true;closeFly();render();if(block(u.sel?.bid))focusEdit(u.sel.bid,u.sel.from+u.sel.text.length);return}
 case 'runExplain':return askQuestion($('custom').value.trim()||'如何理解'+u.sel.text+'？','explain');
 case 'askSel':if(host){closeFly();return hostPrompt(u.sel.text)}rememberInput();closeFly();u.focus=null;u.panel='ask';u.parent=null;u.q='';u.omit=[];u.reset=false;render();return $('prompt').focus();
 case 'writeSel':return plan('selection');
 case 'view':return openQuestion(v,false);
 case 'node':closeDialog();return openQuestion(v);
 case 'continue':openQuestion(n.id);contextDialog();return;
 case 'fork':{const id=n?.parent||n?.id;if(id)openQuestion(id);render();$('prompt').focus();return toast('下一问基于「'+cut(nd(id)?.title||'当前选文',14)+'」')}
 case 'context':return contextDialog();
 case 'contextDone':closeDialog();break;
 case 'nextA':case 'prevA':rememberInput();n.at=(n.at+(k==='prevA'?-1:1)+n.answers.length)%n.answers.length;recallInput();break;
 case 'renameQ':closeDialog();rememberInput();u.parent=n.parent;recallInput();u.q=[u.q,n.title].filter(Boolean).join('\n');render();$('prompt')?.focus();return;
 case 'send':if(u.newBlank&&u.reset&&u.q.trim()){
  const b=createDoc('未命名笔记','');db.docs.unshift(b);const prompt=u.q;switchTo(b);u.q=prompt;u.reset=true;u.panel='ask'
 }return askQuestion(u.q.trim());
 case 'regen':rememberInput();return askQuestion(n.title,'regen');
 case 'stop':return stop();
 case 'checkReq':getA(nd(v)).error=false;toast('已确认中断，未产生完整回答。可以重新生成。');break;
 case 'personal':return addMaterial(getA(nd(v)).text,null,'个人材料 · 未完成');
 case 'questions':return questions();
 case 'see':return see(v,+w);
 case 'fromOld':closeDialog();rememberInput();nd(v).at=+w;u.parent=null;openQuestion(v);return contextDialog();
 case 'blank':closeDialog();rememberInput();u.omit=[];u.bring=[];u.reset=true;u.panel='ask';u.left=false;u.q='';render();return $('prompt').focus();
 case 'blankEnd':u.reset=false;u.newBlank=false;recallInput();break;
 case 'carry':return carry();
 case 'handover':return carry(true);
 case 'bringUp':if(i>0)u.bring.splice(i-1,0,u.bring.splice(i,1)[0]);return carry(scene==='handover',true);
 case 'doneCarry':closeDialog();u.omit=[];break;
 case 'copyCarry':return copyText(u.bring.filter(t=>t.on).map(t=>t.text).concat($('additional').value).join('\n'));
 case 'tray':closeDialog();u.tray=!u.tray;if(mobile())u.panel='';render();if(u.tray)revealTray();return;
 case 'collect':{
  const text=u.take?.aid===a.id&&[a.text,a.extra].some(z=>z.includes(u.take.text))?u.take.text:a.extract;u.take=null;
  modal('摘取原句',note(E(n.title)+' · 回答 '+(n.at+1))+'<textarea id="excerpt" rows="4" readonly>'+E(text)+'</textarea>'+note('选中其中一部分可缩短摘句。不选择则保留全文。加入后仍需勾选。'),foot('addExtract','放入取材区'));return
 }
 case 'addExtract':{const el=$('excerpt'),part=el.value.slice(el.selectionStart,el.selectionEnd);closeDialog();return addMaterial(part||el.value,n,'',part?String(el.selectionStart):'')}
 case 'manual':return modal('粘贴已有材料','<input id="mt" placeholder="来源标题或链接（可选）"><textarea id="raw" placeholder="粘贴原句…"></textarea>'+note('用户提供 · 未核实，不会自动打开链接。'),foot('addManual','放入取材区'));
 case 'addManual':{const text=$('raw').value,title=$('mt').value;closeDialog();return addMaterial(text,null,'未核实 · '+(title||'手动材料'))}
 case 'origin':{const t=d.tray[i];return t.nid?see(t.nid,nd(t.nid).answers.findIndex(r=>r.id===t.aid)):modal(t.title,box(E(t.text)))}
 case 'up':case 'down':closeDialog();return moveTray(i,i+(k==='up'?-1:1));
 case 'drop':closeDialog();return reviseTray(t=>t.splice(i,1));
 case 'undoTray':if(!u.last)return toast('没有可以撤销的取舍');{const z=u.last;reviseTray(()=>d.tray=z);u.last=null;return}
 case 'previewMat':return modal('将使用 '+checked().length+' 条材料',checked().map(t=>box(E(t.condition)+' '+E(t.text))).join('')+note('未采用 '+(d.tray.length-checked().length)+' 条')+d.tray.filter(t=>!t.on).map(t=>note(E(t.text))).join('')+note('未采用内容不会进入草拟，下一步另选目标。'),foot('plan:tray','选择位置',!checked().length||d.lock));
 case 'mutex':d.lock=true;persist();render();return modal('两条材料存在分歧',note('只保留一条，或分别写明适用条件。未处理前无法草拟。')+checked().map((t,j)=>box(E(t.text)+'<input id="term'+j+'" placeholder="补充适用条件">'+btn('only:'+j,'只用这条','check','link'))).join(''),btn('only:-1','都暂缓')+btn('resolve','分情况采用','','primary'));
 case 'only':case 'resolve':{const pair=checked(),terms=pair.map((_,j)=>$('term'+j).value.trim());if(k==='resolve'&&terms.some(t=>!t))return toast('请填写两条条件');closeDialog();return reviseTray(()=>pair.forEach((t,j)=>{if(k==='only')t.on=j===i;else t.condition=terms[j]}))}
 case 'plan':closeDialog();return plan(v);
 case 'replacePlan':d.proposal=null;u.proposalOpen=false;closeDialog();return plan(v,true);
 case 'range':u.plan.range=v;return planForm();
 case 'method':u.plan.method=v;return planForm();
 case 'make':return make();
 case 'expanded':closeDialog();return plan('tray');
 case 'accept':if(p)return confirmPatch();return;
 case 'receipt':return confirmPatch(true);
 case 'peek':u.peek=!u.peek;break;
 case 'later':p.parked=true;u.proposalOpen=false;break;
 case 'resume':closeDialog();if(mobile())u.panel='';u.tray=false;p.parked=false;u.proposalOpen=true;render();q('.patch').scrollIntoView({block:'nearest'});return;
 case 'reject':if(!p||p.waiting)return;d.proposal=null;u.proposalOpen=false;toast('已拒绝，保留 v'+version(d).n);break;
 case 'copyPatch':return copyText(p.text);
 case 'realign':return realign();
 case 'alignAfter':case 'alignReplace':{const target=block($('rebind').value);if(!target)return toast('请选择目标段');return beginProposal({bid:target.id,before:k==='alignAfter'?'':target.t,after:k==='alignAfter',text:p.text,generated:''})}
 case 'history':u.history=!u.history;return historyModal();
 case 'version':case 'source':return historyModal(i,k==='source');
 case 'answerOf':{const t=d.versions[i-1].record.items[+w];return see(t.nid,nd(t.nid).answers.findIndex(x=>x.id===t.aid))}
 case 'compare':return compare(i===version(d).n?Math.max(1,i-1):i,version(d).n);
 case 'restore':return confirmRestore(i);
 case 'doRestore':{u.dropTarget='';u.tray=false;
  if(version(d).n!==cache.restore.base||dirty(d))return toast('当前版本已变');const z=clone(d.versions[cache.restore.n-1]);
  d.title=z.title;d.blocks=z.blocks;d.links=z.links;append(d,'恢复 v'+z.n,{restored:z.n});closeDialog();u.sel=null;toast('已恢复为 v'+version(d).n);break
 }
 case 'export':return exportView();
 case 'download':case 'copy':{
  if(dirty(d)||version(d).n!==cache.exportN)return exportView();
  const text=exportText();return k==='copy'?copyText(text):download(d.title+'-v'+version(d).n+'.txt',text)
 }
 case 'copyDownload':return download('笔记.txt',$('manualCopy').value);
 case 'pack':return pack();
 case 'packDownload':{const doc=clone(d);delete doc.sentQuestions;delete doc.request;doc.proposal=null;delete doc.alt;doc.nodes.forEach(y=>{y.draft='';y.answers.forEach(a=>{delete a.input;delete a.omit})});download(d.title+'.json',JSON.stringify({format:'GitBrain-local-1',doc}),'application/json');return closeDialog()}
 case 'host':if(!d)return toast('请先新建笔记');return host?reviewHost():hostClips();
 case 'grant':{
  const texts=all('[data-host]:checked').map(el=>$('frag'+el.dataset.host).value).filter(t=>t.trim());if(!texts.length)return toast('请指定片段');
  db.permit=true;closeDialog();u.left=false;texts.forEach(t=>addMaterial(t,null,'dsh · 手动提供 · 未核实'));return
 }
 case 'revoke':db.permit=false;closeDialog();toast('已撤销模拟授权，已引入的材料仍保留');break;
 case 'bind':case 'relink':{
  closeFly();const options=id=>d.blocks.map((z,i)=>'<option value="'+z.id+'" '+(id===z.id?'selected':'')+'>'+E(cut(z.t,30))+'</option>').join('');
  modal('关联前提','<label>这个段落<select id="tar" '+(p?'disabled':'')+'>'+options(p?.bid||u.sel?.bid)+'</select></label><label>依赖于<select id="src">'+options(d.blocks[0].id)+'</select></label>'+note(p?'仅在接受提案后建立关系。':'事后补充，不改变原先的来源记录。'),foot('doBind:'+(v||''),'确认关联'));return
 }
 case 'doBind':{const source=$('src').value,target=$('tar').value;if(source===target)return toast('请选两个不同的段');if(p)p.bind=source;else {d.links=d.links.filter(l=>l.id!==v);d.links.push({id:uid(),source,target,base:block(source).t});version(d).links=clone(d.links)}closeDialog();toast('已记录关联');break}
 case 'conditions':return conditions();
 case 'condition':return condition();
 case 'tryCond':{
  const mode=$('cmode').value,t=$('cond').value,b=d.blocks[0],j=Number(t.match(/=\s*(\d+)/)?.[1]);if(!j)return toast('请写出 dₖ = 正整数');
  if(mode==='test')return modal('试算结果',box('除数 '+Math.sqrt(j)+'，得分 '+16/Math.sqrt(j))+note('正式稿未改变。'),btn('condition','返回')+btn('close','完成','','primary'));
  if(d.proposal)return toast('请先处理已有提案');
  return beginProposal({bid:b.id,before:mode==='other'?'':b.t,after:mode==='other',text:mode==='remove'?'':(mode==='other'?'另一例 · ':'')+t})
 }
 case 'reviewOk':case 'reviewPatch':{
  const l=d.links.find(z=>z.id===v),s=block(l.source),b=block(l.target);if(!s||!b)return toast('位置失效，请重新关联');
  if(k==='reviewOk'){l.base=s.t;version(d).links=clone(d.links);persist();render();return conditions()}
  if(p)return toast('请先处理当前提案');const div=Math.sqrt(Number(s.t.match(/=\s*(\d+)/)?.[1]));
  const text=d.kind==='formula'&&div?(b.t.includes('除数')?'除数 √dₖ = '+div+'。':'缩放后得分为 16 ÷ '+div+' = '+16/div+'。'):b.t;
  return beginProposal({bid:b.id,before:b.t,text,condition:v,observed:s.t})
 }
 case 'demo':return demo();
 case 'sample':return sample(v);
 case 'fault':closeDialog();if(v==='expire')return exit();if(v==='disk')return modal('本机也未保存',note('模拟存储空间已满，请在离开前复制草稿。')+box(E(words(d.blocks))),btn('rawDraft','复制当前草稿','copy','primary'));fault=v;return toast('已设置下次操作的演示情境');
 case 'keepDraft':case 'applyTitle':{
  if(k==='keepDraft'||version(d).n===3)db.docs.push(createDoc(k==='keepDraft'?d.alt.title:'考前复习',d.alt.text));
  if(k==='applyTitle'){d.title=d.alt.title;append(d,'手动合入标题')}
  delete d.alt;closeDialog();break
 }
 default:return toast('此操作暂时不可用')
 }
 persist();render()
}
function exit(){if(task)stop();closeFly();closeDialog();db.logged=false;persist();render()}
root.addEventListener('click',e=>{
 if(e.target.dataset.use!=null&&!selection()?.toString())return q('[data-take="'+e.target.dataset.use+'"]')?.click();
 const b=e.target.closest('[data-do]');if(b&&!b.disabled)act(b.dataset.do)
});
root.addEventListener('change',e=>{
 const t=e.target,i=t.dataset;
 if(t.id==='place'){u.plan.bid=t.value;u.plan.range='all';planForm()}
 if(t.id==='whole'){const input=$('custom').value;u.whole=t.checked;showExplain();$('custom').value=input}
 if(t.id==='withTitle'||t.id==='still')exportText();
 if(t.id==='verA'||t.id==='verB')compare(+$('verA').value,+$('verB').value);
 if(i.take!=null){const k=+i.take;reviseTray(rows=>rows[k].on=t.checked);q('[data-take="'+k+'"]')?.focus()}
 if(i.host!=null)$('hc').textContent='仅带入 '+all('[data-host]:checked').length+' 条 · 不写入正文';
 if(i.context!=null){if(t.checked)u.omit=u.omit.filter(k=>k!==+i.context);else u.omit.push(+i.context)}
 if(i.context!=null){rememberInput();persist()}
 if(i.bring!=null)u.bring[+i.bring].on=t.checked
});
let composing=false;
root.addEventListener('compositionstart',()=>composing=true);
root.addEventListener('compositionend',e=>{composing=false;if(e.target.dataset.b)e.target.dispatchEvent(new Event('input',{bubbles:true}))});
root.addEventListener('input',e=>{
 const t=e.target,d=current();
 if(t.dataset.b&&!composing){
  if(host)host.edited(t);
  u.hideTools=true;const b=block(t.dataset.b);b.t=t.innerText.replace(/\r\n?/g,'\n');u.sel={bid:b.id,text:b.t,from:0};closeFly();
  schedule()
 }
 if(t.id==='prompt'){u.q=t.value;rememberInput();persist()}
 if(t.id==='patchText'){
  d.proposal.text=t.value;const warning=reason(d.proposal);$('blocker').textContent=warning;
  if(q('[data-do="accept"]'))q('[data-do="accept"]').disabled=!!warning;persist()
 }
 if(t.id==='search'||t.id==='findQ'){
  const type=t.id==='search'?'doc':'question',items=all('[data-'+type+']');
  items.forEach(b=>b.hidden=!b.dataset[type].toLowerCase().includes(t.value.trim().toLowerCase()));$('noResults').hidden=items.some(x=>!x.hidden)
 }
 if(t.id==='ntitle'||t.id==='ntext')validateText();
 if(t.dataset.btext!=null)u.bring[+t.dataset.btext].text=t.value
});
function detectSelection(){
 const s=selection();if(!s?.rangeCount||s.isCollapsed||$('dialog').open)return;
 const r=s.getRangeAt(0),el=r.commonAncestorContainer,base=(el.nodeType===1?el:el.parentElement)?.closest('.edit,[data-answer]');
 if(!base)return;
 if(base.dataset.answer){
  const n=nd(base.dataset.answer);if(!getA(n)?.complete)return;
  u.take={aid:getA(n).id,text:s.toString()};
  const r=s.getRangeAt(0).getBoundingClientRect(),f=$('fly'),bb=$('app').getBoundingClientRect();
  f.innerHTML='<div class="float">'+btn('useReply:'+n.id,'摘到笔记','quote','link')+'</div>';
  u.fly='selection';f.style.top=Math.max(0,r.top-bb.top-f.offsetHeight-6)+'px';f.style.left=Math.min(r.left-bb.left,bb.width-f.offsetWidth-8)+'px';return
 }
 const before=r.cloneRange();before.selectNodeContents(base);before.setEnd(r.startContainer,r.startOffset);
 const text=r.toString();if(!text)return;
 u.sel={bid:base.dataset.b,text,from:before.toString().length};s.removeAllRanges();selectFly()
}
root.addEventListener('pointerup',e=>{if(e.target.closest('.edit,[data-answer]'))setTimeout(detectSelection,0)});
root.addEventListener('keydown',e=>{
 if(e.isComposing||composing)return;
 if($('dialog').open){if(host&&e.key==='Escape'){closeDialog();return}if(e.key==='Enter'&&e.target.id==='rename')q('.mfoot .primary').click();return}
 if(!db.logged)return;
 const mod=e.ctrlKey||e.metaKey;
 if(e.key==='Escape'){if(u.chatOnly)act('showBoth');else if(u.left)act('left');else if(u.fly==='selection'){closeFly();u.take=null}else if(u.fly)act('clearSel');else if(u.proposalOpen&&!current().proposal?.waiting)act('later');else if(u.graph)act('graph');else if(u.tray)act('tray');else if(u.panel)act('ask');return}
 if(!host&&mod&&e.key.toLowerCase()==='k'){e.preventDefault();listModal()}
 if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();sync()}
 if(e.key==='Enter'&&!e.shiftKey){
  if(e.target.id==='prompt'||e.target.id==='custom'){e.preventDefault();act(e.target.id==='custom'?'runExplain':'send')}
  else if(e.target.matches('h1'))act('rename');
  else if(e.target.dataset.b){
   const el=e.target,b=block(el.dataset.b),r=selection().getRangeAt(0),q=r.cloneRange();q.selectNodeContents(el);q.setEnd(r.startContainer,r.startOffset);e.preventDefault();
   const offset=q.toString().length,rest=b.t.slice(offset+r.toString().length);b.t=b.t.slice(0,offset);act('addBlock:'+b.id);
   const next=current().blocks[current().blocks.indexOf(b)+1];next.t=rest;render();focusEdit(next.id,0);schedule()
  }
 }
 if(e.key==='Backspace'&&e.target.dataset.b&&!e.target.textContent.trim()&&current().blocks.length>1){
  const b=block(e.target.dataset.b),i=current().blocks.indexOf(b),dest=current().blocks[i-1]||current().blocks[1];e.preventDefault();u.sel={bid:b.id};act('dropBlock');focusEdit(dest.id,dest.t.length)
 }
});
root.addEventListener('keyup',e=>{if(e.key==='Shift'&&e.target.dataset.b)detectSelection()});
root.addEventListener('scroll',e=>{if(e.target.id==='sheet'&&u.fly&&u.fly!=='selection')placeFly()},true);
let drag;
root.addEventListener('pointerdown',e=>{
 if(e.target.id==='resize'||e.target.id==='gdrag'){e.target.setPointerCapture(e.pointerId);drag={type:e.target.id,x:e.clientX,y:e.clientY,w:$('sheet').offsetWidth,h:u.height};e.preventDefault()}
});
root.addEventListener('pointermove',e=>{
 if(!drag)return;
 if(drag.type==='resize'){resizeW=Math.max(390,Math.min(innerWidth-390,drag.w+drag.x-e.clientX));$('app').style.setProperty('--rw',resizeW+'px')}
 else{u.height=Math.min(innerHeight*.42,Math.max(135,drag.h+e.clientY-drag.y));q('.graph').style.height=u.height+'px'}
});
root.addEventListener('pointerup',()=>drag=null);
root.addEventListener('dragstart',e=>{if(e.target.dataset.index)e.dataTransfer.setData('text/x-gb',e.target.dataset.index)});
root.addEventListener('dragover',e=>{if(e.target.closest('.material'))e.preventDefault()});
root.addEventListener('drop',e=>{const b=e.target.closest('.material'),from=e.dataTransfer.getData('text/x-gb');if(b&&from){e.preventDefault();moveTray(+from,+b.dataset.index)}});
let lastWidth=innerWidth;
window.addEventListener('resize',()=>{if(host)return;
 if(innerWidth!==lastWidth){u.left=false;lastWidth=innerWidth;if(mobile()&&u.panel&&u.tray)u.panel='';render()}
},{signal:controller.signal});
db.docs=db.docs.filter(d=>!d.trash||Date.now()-d.trash<30*864e5);
render();
