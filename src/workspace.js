function nav(d){
 const recent=db.docs.filter(x=>!x.trash).sort((a,b)=>version(b).time-version(a).time);
 const item=x=>'<div class="docitem '+(d===x?'selected':'')+'"><button data-do="doc:'+x.id+'"><span class="file '+x.kind+'">'+icon(({attention:'book-open-text',formula:'sigma',layers:'layers',prob:'boxes'})[x.kind]||'file-text',16)+'</span><span>'+E(x.title)+'</span></button>'+ib('docMenu:'+x.id,'ellipsis','笔记选项')+'</div>';
 return '<aside id="nav"><div class="brand">'+logo+'<b>GitBrain</b><div class="grow"></div>'+ib('left','panel-left','收起笔记栏')+'</div><div class="navbody">'+
 '<div class="newrow">'+btn('new','新建笔记','plus','primary')+btn('newMenu','','chevron-down','primary','更多创建方式')+'</div>'+
 btn('search',host?'搜索笔记':'搜索笔记<kbd>Ctrl K</kbd>','search','search')+
 '<div class="nscroll"><div class="section">我的笔记<span>'+recent.length+'</span></div>'+recent.map(item).join('')+
 (d?'<div class="line"></div><button class="section historytitle" data-do="history">'+icon('history')+'版本历史'+icon(u.history?'chevron-down':'chevron-right',14)+'</button><div class="timeline">'+d.versions.slice().reverse().slice(0,u.history?50:3).map((v,i)=>'<button data-do="version:'+v.n+'"><i></i><span><em>v'+v.n+'</em> '+E(v.label)+(i===0?'<small>当前</small>':'')+'<time>'+fmt(v.time)+'</time></span></button>').join('')+'</div>':'')+'</div>'+
 '<div class="navbottom">'+(host?btn('gbLocal','本机副本','hard-drive'):'')+btn('host',host?'粘贴会话原句':'从 dsh 取材','quote')+btn('trash','回收站','trash-2')+btn('settings',host?'保存与恢复':'演示设置','settings')+'</div></div></aside>'
}
function paperbar(d){
 return '<div class="paperbar"><button data-do="left" title="打开笔记库" class="identity">'+logo+'GitBrain '+icon('chevron-down',14)+'</button><div class="grow"></div>'+
 btn('version:0',syncLabel(),'','status','保存与版本历史').replace('<button','<button id="sync"')+ib('menu','ellipsis','笔记选项')+
 (!host&&u.panel&&!mobile()?ib('chatOnly','panel-right-close','收起笔记'):'')+'</div>'
}
function paragraph(d,b,i){
 const s=u.sel,sel=s?.bid===b.id&&s.text&&b.t.slice(s.from,s.from+s.text.length)===s.text;
 const p=d.proposal,active=p&&u.proposalOpen&&p.bid===b.id;
 const area=u.tray&&(block(u.dropTarget)?.id||block(u.sel?.bid)?.id||d.blocks[0].id)===b.id;
 const mark=active?{text:p.before,from:p.from}:sel&&!u.hideTools&&(u.fly||u.showMark||area||d.diagramId===b.id)?s:null;
 const matches=mark&&b.t.slice(mark.from,mark.from+mark.text.length)===mark.text;
 const html=matches&&mark.text?E(b.t.slice(0,mark.from))+'<mark class="'+(active?'target':'')+'">'+E(mark.text)+'</mark>'+E(b.t.slice(mark.from+mark.text.length)):E(b.t);
 const source=originOf(d,b),links=pending(d).filter(l=>l.target===b.id);
 const badge=source&&host?host.byline(source):source?btn('source:'+source.n,'已写入 v'+source.n+' · '+(source.record.items?.length||0)+' 条来源','quote','source','为何这样写')+(source.n===version(d).n?btn('export','带回会话','corner-up-left','source backChat'):''):'';
 const ref=links.length?btn('conditions','待查','circle-alert','source amber'):'';
 const art=!host&&d.kind==='attention'&&d.diagramId===b.id&&!u.hideArt;
 return '<div class="block" id="b'+b.id+'">'+ib('selectBlock:'+b.id,'grip-vertical','选择整段或更多操作','handle')+
 '<div class="edit '+(d.kind==='attention'&&i===0?'lead':'')+'" role="textbox" aria-label="第 '+(i+1)+' 段" data-b="'+b.id+'" data-place="输入正文，或选中文字提问…" contenteditable="plaintext-only" spellcheck="false">'+html+'</div>'+badge+ref+
 (!host&&area?tray(d):'')+
 (active?proposal(p):'')+(art?figure():'')+'</div>'
}
function workspace(d){
 if(host)return host.sheet(d);
 const p=d.proposal;
 return '<section class="center">'+
 paperbar(d)+(u.graph?graph(d):'')+'<div id="sheet"><article><div class="dochead"><h1 data-do="rename" tabindex="0" role="button">'+E(d.title)+'</h1></div>'+
 (d.alt?btn('drafts','本机草稿待处理','file-clock','amber'):'')+
 (d.kind==='formula'?'<div class="notice">'+icon('flask-conical')+' 条件实验'+btn('condition','调整前提','sliders-horizontal','link')+btn('conditions','复核 '+pending(d).length,'list','link')+'</div>':'')+
 (pending(d).length&&d.kind!=='formula'?btn('conditions',pending(d).length+' 段待复核','circle-alert','amber'):'')+
 (p&&!u.proposalOpen?btn('resume','继续审核暂存修改','pen-line','outline'):'')+
 (p&&u.proposalOpen&&!block(p.bid)?proposal(p):'')+
 d.blocks.map((b,i)=>paragraph(d,b,i)).join('')+
 '<div class="endline">'+btn('addBlock','添加段落','plus')+'</div></article></div>'+
 ((d.tray.length&&!u.tray&&!u.proposalOpen)||!u.panel||mobile()?'<div class="returnbar">'+(d.tray.length&&!u.tray&&!u.proposalOpen?btn('composeHere','已摘 '+d.tray.length+' 句','quote','link'):'')+'<div class="grow"></div>'+((!u.panel||mobile())?btn('showBoth',host?'本稿问题与追问':'回到会话','messages-square','light'):'')+'</div>':'')+'</section>'
}
function originOf(d,b){
 for(let i=d.versions.length-1;i>=0;i--){
  const v=d.versions[i];
  if(v.blocks.find(x=>x.id===b.id)?.t!==b.t)return null;
  if(v.record.target===b.id)return v;
  if(v.record.restored)i=v.record.restored
 }
}
function render(reset=false){
 if(!u.panel)u.chatOnly=false;
 const d=current(),app=$('app'),sheet=$('sheet'),scroll=reset?0:sheet?.scrollTop||0;
 const side=reset?0:$('queryScroll')?.scrollTop||0;
 const gs=$('gscroll'),gxy=gs?[gs.scrollLeft,gs.scrollTop]:[0,0];
 const focused=root.activeElement,anchor=focused?.dataset?.b;
 const writing=focused?.id==='prompt'?[focused.selectionStart,focused.selectionEnd]:null;
 let offset=0;
 if(anchor&&selection()?.rangeCount){
  const r=selection().getRangeAt(0).cloneRange();r.selectNodeContents(focused);r.setEnd(selection().anchorNode,selection().anchorOffset);offset=r.toString().length
 }
 if(!db.logged){app.innerHTML='<div class="login">'+logo+'<h1>进入我的笔记</h1>'+note('本地演示身份 · 登录不会连接外部服务')+btn('login','进入个人空间','user-round','primary')+'</div>';return}
 app.className=(u.left?'navOn ':'')+(u.panel?'asideOn ':'')+(u.tray?'trayOn':'');
 app.style.setProperty('--rw',resizeW?resizeW+'px':'47%');
 app.innerHTML=(u.left?nav(d):'')+(u.left?'<button class="veil" data-do="left" aria-label="关闭列表"></button>':'')+
 (d?'<main><div class="layout '+(u.chatOnly?'chatOnly':'')+'">'+(u.panel?explore(d)+'<div id="resize"></div>':'')+workspace(d)+(u.panel&&!host?'<svg id="links" aria-hidden="true"></svg>':'')+'</div></main>':'<main><div class="login">'+logo+'<h1>我的笔记</h1>'+btn('new','新建笔记','plus','primary')+btn('search','打开已有笔记','search')+btn('trash','回收站','trash-2')+'</div></main>');
 if($('sheet'))$('sheet').scrollTo({top:scroll,behavior:'instant'});
 if($('queryScroll'))$('queryScroll').scrollTop=side;
 if($('gscroll'))$('gscroll').scroll(...gxy);
 if(anchor&&block(anchor)&&!reset)focusEdit(anchor,offset);
 if(writing&&$('prompt')&&!reset){$('prompt').focus({preventScroll:true});$('prompt').setSelectionRange(...writing)}
 if(u.fly&&!reset&&u.fly!=='selection')placeFly();
 entrance();if(host){syncPane();host.draw()}scheduleLinks()

}
function focusEdit(id,offset){
 const el=q('[data-b="'+id+'"]');if(!el)return;
 el.focus({preventScroll:true});
 const r=document.createRange(),it=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n=it.nextNode();
 while(n&&offset>n.length){offset-=n.length;n=it.nextNode()}
 if(n)r.setStart(n,Math.min(n.length,offset));else r.selectNodeContents(el);
 r.collapse(!!n);selection().removeAllRanges();selection().addRange(r)
}
function spotlight(id){
 const el=$('b'+id);if(!el)return;
 el.scrollIntoView({block:'nearest'});el.classList.remove('flash');requestAnimationFrame(()=>el.classList.add('flash'))
}
function closeFly(){u.fly='';$('fly').innerHTML=''}
function placeFly(){
 const p=q('#sheet mark')||q('#b'+u.sel?.bid+' .edit'),f=$('fly');if(!p||!f.firstChild)return;
 const r=p.getBoundingClientRect(),b=f.getBoundingClientRect(),up=r.bottom+8+b.height>innerHeight-10&&r.top-b.height>32;
 const bounds=$('app').getBoundingClientRect(); f.style.left=Math.min(Math.max(8,r.left-bounds.left),bounds.width-b.width-8)+'px';
 f.style.top=Math.max(4,(up?r.top-b.height-8:Math.min(bounds.bottom-b.height-8,r.bottom+8))-bounds.top)+'px'
}
function float(body){
 $('fly').innerHTML='<div class="float">'+body+'</div>';placeFly()
}
function selectFly(blockMode=false){
 u.fly='select';u.showMark=true;u.hideTools=false;if(mobile())u.panel='';render();
 float('<div class="hrow">'+btn('explain','解释','sparkles','link')+btn('askSel','追问','git-branch')+btn('writeSel','改写','pen-line')+ib('clearSel','x','收起')+'</div>'+(blockMode?'<div class="line"></div><div class="hrow">'+btn('bind','关联前提','link-2')+btn('addBlock:'+u.sel.bid,'下方插入','plus')+ib('dropBlock','trash-2','删除本段')+'</div>':''))
}
function showExplain(stage='start',n=null){
 const b=block(u.sel?.bid);if(!b||!u.sel.text)return toast('请先选中一段原文');
 u.fly=stage;u.showMark=true;u.hideTools=false;if(mobile())u.panel='';render();
 const scope=u.whole?b.t:u.sel.text;
 const head='<div class="hrow"><strong>'+icon('sparkles')+' 划词解释</strong><div class="grow"></div>'+ib('clearSel','x','收起')+'</div>';
 const body=stage==='start'?'<div class="scopeRow">选中 <mark>'+E(cut(u.sel.text,54))+'</mark></div><div class="send">将发送　'+E(cut(scope,220))+(len(scope)>220?'<details><summary>展开全文</summary>'+E(scope)+'</details>':'')+'</div>'+note((u.whole?'选中词及所在段':'仅选中 '+len(u.sel.text)+' 字')+' · 只解释，不改笔记')+
 '<label><input type="checkbox" id="whole" '+(u.whole?'checked':'')+'>带上所在段</label><input placeholder="想了解什么？可直接解释" id="custom">'+
 '<div class="hrow">'+btn('clearSel','取消')+'<div class="grow"></div>'+btn('runExplain','解释选区','sparkles','primary')+'</div>':stage==='wait'?box('正在解释…')+btn('stop','停止','square'):
 '<b>'+E(cut(u.sel.text,36))+'</b>'+note('本地示例回答 · 未核实')+'<p>'+E(getA(n).text)+'</p><div class="hrow">'+btn('node:'+n.id,'继续追问','git-branch','outline')+btn('direct:'+n.id,'改写这句','pen-line','primary')+'</div>';
 float(head+body);if($('custom'))$('custom').focus({preventScroll:true})
}
