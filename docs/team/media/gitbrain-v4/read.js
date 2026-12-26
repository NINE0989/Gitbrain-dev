
let excerpt,originY=0,annotationKind,materialTarget='new'
const annotations=()=>[...p.marks,...p.notes,...p.threads].filter(a=>!a.node||a.node===root().id).sort((a,b)=>a.section-b.section||a.at-b.at)
const annotated=k=>[...p.marks,...p.notes,...p.threads].find(t=>t.id===k)
function reading(opts={}){
 const n=root(),work=$('#work')
 const desc=p.originalQuestion?'初始问题 · 本地模拟回答':p.sourceURL?'网页摘录':p.sourceType||'阅读原文'
 const length=count(n)
 work.innerHTML=`<article class="reading"><div class="subtitle">${icon('book',16)}<span>${esc(desc)}</span><span>${length}</span></div>
 <h1>${esc(p.originalQuestion||n.title)}</h1>
 ${p.image?'<img src="'+p.image+'" alt="导入的图片">':''}
 ${p.sourceURL?'<p><a target="_blank" rel="noopener noreferrer" href="'+esc(p.sourceURL)+'">在新标签页阅读来源 ↗</a></p>':''}
 ${n.parts.map((v,i)=>`<section data-part="${i}">${v.name?'<h2>'+esc(v.name)+'</h2>':''}<p>${esc(v.text)}</p></section>`).join('')}
 <div class="end">${btn('thought','记下想法','pen')+btn('view:explore','查看探索','branch')+btn('view:write','开始写作','arrow')}</div></article>
 <div class="readerProgress"><b></b><span></span></div>`
 work.scrollTop=p.readY||0
 work.onscroll=()=>{floating.innerHTML='';readingProgress()}
 $('.reading img')?.addEventListener('load',()=>{work.scrollTop=p.readY||0;markRead();readingProgress()})
 markRead();readingProgress()
 if(opts.locate!=null)locate(opts.locate,opts.source)
 appear($('.reading'),opts.source?'translateX(-12px)':'translateY(8px)')
}
function readingProgress(){
 const work=$('#work');if(!p||p.view!=='read'||!$('.readerProgress'))return
 p.readY=work.scrollTop;p.progress=Math.round(clamp((work.scrollTop+work.clientHeight)/(work.scrollHeight-100),0,1)*100)
 $('.readerProgress b').style.width=p.progress+'%';$('.readerProgress span').textContent='阅读 '+p.progress+'%';defer()
}
function spanFor(el,info){
 if(!el?.firstChild||!info?.text||el.firstChild.nodeType!==3)return
 const text=el.firstChild.data,at=info.at
 if(at==null||at<0||text.slice(at,at+info.text.length)!==info.text)return
 const r=new Range();r.setStart(el.firstChild,at);r.setEnd(el.firstChild,at+info.text.length);return r
}
const sectionEl=i=>$('.reading [data-part="'+i+'"]')
function markRead(){
 if(!$('.reading'))return
 all('.reading .marker').forEach(e=>e.remove())
 const buckets={},ranges=[]
 for(const a of annotations()){
  const section=sectionEl(a.section);if(!section)continue
  const r=spanFor($(a.field==='name'?'h2':'p',section),a)
  if(r)ranges.push(r)
  const key=a.section
  ;(buckets[key]??=[]).push({item:a,r})
 }
 if(CSS.highlights){CSS.highlights.set('saved',new Highlight(...ranges));CSS.highlights.delete('focusQuote')}
 for(const [key,group] of Object.entries(buckets)){
  const s=sectionEl(key),top=(group[0].r?.getClientRects()[0]?.top||s.getBoundingClientRect().top)-s.getBoundingClientRect().top
  s.insertAdjacentHTML('beforeend',`<button style="top:${Math.max(0,top-2)}px" class="marker" title="查看旁注" data-a="marks:${key}">${icon('chat',14)}${group.length}</button>`)
 }
}
function locate(i,src){
 if(mobile()){closed=true;app.classList.add('closed')}
 const work=$('#work')
 if(i==='top'){work.scrollTop=0;return}
 const section=sectionEl(i);if(!section)return
 const r=src&&spanFor($(src.field==='name'?'h2':'p',section),src)
 const y=r?.getBoundingClientRect().top||section.getBoundingClientRect().top
 work.scrollTop+=y-work.getBoundingClientRect().top-work.clientHeight*.27
 if(r&&CSS.highlights)CSS.highlights.set('focusQuote',new Highlight(r))
 else{section.classList.remove('found');void section.offsetWidth;section.classList.add('found')}
 readingProgress()
}
function original(n){
 if(!n)return {section:0}
 while(n.parent&&n.parent!==root().id&&byId(n.parent))n=byId(n.parent)
 return {section:n.section||0,at:n.at,text:n.quote,field:n.field}
}
function follow(n){
 const src=original(n);hot=n?.id||root().id
 if(p.view==='write')returning=true
 enter('read',{locate:src.section,source:src})
}
function selectPhrase(){
 if(!p||p.view==='write'||mode||dialog.open)return
 const s=getSelection()
 if(!s.rangeCount||s.isCollapsed||!s.toString().trim())return
 const r=s.getRangeAt(0),el=r.startContainer.parentElement.closest('p,h2')
 if(!el||!el.closest('section[data-part]')||!el.contains(r.endContainer))return
 const pre=r.cloneRange();pre.selectNodeContents(el);pre.setEnd(r.startContainer,r.startOffset)
 const text=r.toString().trim(),at=pre.toString().length+r.toString().indexOf(text)
 const box=r.getBoundingClientRect()
 originY=box.top+box.height/2
 excerpt={node:el.closest('.paper')?.dataset.id||root().id,section:+el.closest('section').dataset.part,field:el.matches('h2')?'name':'text',text,at}
 floating.innerHTML=`<div class="selection">${btn('askQuote','追问 AI','spark','blue')+btn('noteQuote','记想法','pen')+(excerpt.node===root().id?btn('mark','高亮','mark'):'')+btn('clip','摘录','quote')+ib('quoteWrite','penbox','写入文稿')}</div>`
 const bar=floating.firstChild
 bar.style.left=clamp(box.left,7,innerWidth-bar.offsetWidth-7)+'px';bar.style.top=clamp(box.top>145?box.top-bar.offsetHeight-10:box.bottom+8,8,innerHeight-bar.offsetHeight-8)+'px'
}
document.addEventListener('pointerup',e=>{if(e.target.closest('.reading,.paper')&&!drag)requestAnimationFrame(selectPhrase)})
document.addEventListener('keyup',e=>{if(e.shiftKey&&e.key.startsWith('Arrow'))selectPhrase()})
function refreshMarks(){save();sidebar();if(p.view==='read')markRead();else if(p.view==='explore')highlight()}
function pinLine(closing=false){
 const work=$('#work'),article=$('.reading')
 if(!article||!work)return ()=>{}
 const info=thread||excerpt,s=sectionEl(info?.section)
 const range=s&&spanFor($(info.field==='name'?'h2':'p',s),info)
 const top=()=>range?.getClientRects()[0]?.top??s?.getBoundingClientRect().top??0
 const left=article.getBoundingClientRect().left,y=top()
 return ()=>{
  const dx=left-article.getBoundingClientRect().left
  if(!closing&&mobile()&&y>innerHeight*.4)work.scrollTop+=y-innerHeight*.29
  else work.scrollTop+=top()-y
  if(dx&&motion())article.animate([{translate:dx+'px 0'},{translate:'0 0'}],{duration:285,easing:ease})
  markRead();readingProgress()
 }
}
function closeDock(){
 const restore=pinLine(true)
 const el=$('#dock');if(el){el.innerHTML='';el.style.top=''}
 thread=null;inspector=null;getSelection()?.removeAllRanges()
 restore()
}
function showDock(title,html,foot=''){
 const el=$('#dock')
 const fresh=!el.firstChild,restore=fresh?pinLine():null
 el.innerHTML=`<div class="row head"><h4 class="grow">${esc(title)}</h4>${ib('dismiss','close','收起')}</div>${html}${foot?'<div class="foot row">'+foot+'</div>':''}`
 if(fresh)appear(el,'translateY(8px)')
 restore?.()
}
function showAnnotations(i){
 const entries=annotations().filter(t=>t.section===+i);excerpt=entries[0]
 if(entries.length===1)return showAnnotation(entries[0])
 showDock('这段的旁注',`<div class="stack">${entries.map(t=>option('annotation:'+t.id,t.comment||t.turns?.[0]?.q||'高亮',short(t.text,50),t.comment?'pen':t.turns?'chat':'mark')).join('')}</div>`)
}
function showAnnotation(t){
 if(!t)return
 if(p.view!=='read')enter('read')
 locate(t.section,t);originY=innerHeight*.3
 if(t.turns)return showThread(t)
 if(t.comment!=null)return noteForm(t,t)
 excerpt=t;showDock('高亮原文',`<div class="quote">${esc(t.text)}</div>`,btn('unmark:'+t.id,'取消高亮')+btn('noteQuote','记想法','pen')+btn('askQuote','追问 AI','spark','blue'))
}
function startThread(info){
 const prior=p.threads.find(t=>t.node===info.node&&t.at===info.at&&t.section===info.section&&t.text===info.text)
 showThread(prior||{...info,id:id(),turns:[]})
}
function showThread(t){
 thread=t
 const turns=t.turns.map((v,i)=>`<div class="q">${esc(v.q)}</div><div class="reply"><small>模拟回答 · ${i+1}</small><p>${esc(v.a)}</p></div>`).join('')
 showDock('沿着原句追问',`<div class="quote">${esc(t.text)}</div><div class="log">${turns}</div>
 <textarea id="follow" rows="2" placeholder="${t.turns.length?'接着上一轮追问…':'想弄懂哪一点？'}">${esc(t.draft||'')}</textarea>`,
 (t.turns.length?btn('expandThread',t.branch?'查看分支':'展开探索','branch','blue'):'<small>本地模拟问答</small>')+'<span class="push"></span>'+btn('follow','发送','send','primary'))
 const field=$('#follow');field.focus({preventScroll:true});$('.log').scrollTop=$('.log').scrollHeight
 field.oninput=()=>{t.draft=field.value;if(t.draft)keepThread(t)}
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();reply()}}
}
function keepThread(t){
 if(!p.threads.includes(t))p.threads.push(t)
 refreshMarks()
}
function reply(){
 const t=thread,q=$('#follow').value.trim()||'请解释这段话'
 const a=respond(q,t.text,t.turns)
 t.turns.push({q,a});t.draft='';keepThread(t)
 if(t.branch&&byId(t.branch)){const n=byId(t.branch);n.turns=clone(t.turns);n.parts=[{name:'',text:a}];save();if(p.view==='explore'){const el=paper(n.id);observer?.unobserve(el);el.outerHTML=renderPaper(n,p.nodes.indexOf(n));observer?.observe(paper(n.id));arrange()}}
 showThread(t)
}
function respond(q,text,turns){
 const context=[q,text,turns[0]?.q].join(' ')
 const detail=turns.length>0
 let a
 if(/插件|Web|聊天工具|写作工具/i.test(context))a=detail?'可以观察一个具体动作。只想留下一句话时，在原处摘录就够了。需要对照两个方案、写下理由并交付文稿时，再带着原句进入工作区。':'先区分捕捉想法和组织文稿这两件事。插件适合留住阅读中的片段，独立工作区则适合并排比较、核对来源和长时间写作。'
 else if(/阅读|注意力|打断|分心|读者|旁注|记住/.test(context))a=detail?'可以做一个对照。读第一篇文章时遇到疑问就查，读第二篇时先在页边写下问题。读完再比较哪些地方需要回读，以及还记得几个问题产生的理由。':'一个人离开原文查资料，回来时既要找到刚才读的那句话，又要想起为什么停下来。把问题就近记在原句旁，能让读者自己决定何时深入。'
 else if(/城市|旅行|漫步/.test(context))a='可以把路线按时间和停留目的分开。先选一段适合慢走的主线，再为雨天和临时休息准备两个可以切换的地点。'
 else a=detail?'沿着上一轮的思路，先找一个支持它的例子，再找一个反例。两者的条件差异，可能就是值得继续追问的地方。':'可以从「'+short(text||q,48)+'」里的一个具体场景开始。谁遇到了这个问题？他原本会怎么做？先写下你观察到的事实，再区分哪些是你的推断。'
 const d=p?.decisions.find(d=>!d.off&&(!d.targets.length||d.targets.includes(hot)))
 return a+(d?'\n\n参考已记录观点 · '+d.title:'')
}
function noteForm(info,existing){
 excerpt=info;inspector=existing
 showDock(existing?'我的想法':'记下想法',(info.text?`<div class="quote">${esc(info.text)}</div>`:'')+`<textarea id="note" rows="4" placeholder="这一刻，你想到了什么？">${esc(existing?.comment||'')}</textarea>`,btn('noteBranch',existing?.branch?'查看分支':'展开探索','branch','blue')+'<span class="push"></span>'+btn('noteSave','保存想法','check','primary'))
 $('#note').focus({preventScroll:true})
}
function saveIdea(expand){
 const text=$('#note').value.trim();if(!text)return $('#note').focus()
 const t=inspector||{...excerpt,id:id()}
 t.comment=text;if(!inspector)p.notes.push(t)
 const n=byId(t.branch)
 if(n){n.parts[0].text=text;n.title=short(text,22)}
 refreshMarks()
 if(expand||t.node!==root().id)return branchFrom(t)
 closeDock();notify('已保存在原句旁')
}
function branchFrom(t){
 const parent=byId(t.node)||root()
 let n=byId(t.branch)
 if(!n){
  const answer=t.comment||t.turns.at(-1).a
  n=node(short(t.comment||t.turns[0].q,26),[['',answer]],parent.id,t.section||0,t.turns?.at(-1)?.q||'')
  Object.assign(n,{quote:t.text,at:t.at,field:t.field,kind:t.comment?'thought':'ai',turns:clone(t.turns||[])})
  p.nodes.push(n);t.branch=n.id
 }
 const r=p.view==='read'?spanFor(sectionEl(t.section)?.querySelector(t.field==='name'?'h2':'p'),t)?.getClientRects()[0]:null
 const y=r?r.top+r.height/2:originY
 hot=n.id;sel=[];mode=false;overview=false;parent.fold=false
 if(parent.parts[n.section])parent.parts[n.section].fold=false
 save();enter('explore',{target:n.id,y:clamp(y||220,130,innerHeight-165),pair:true})
}
function clip(){
 const m={id:id(),title:short(excerpt.text,22),type:'摘录',text:excerpt.text,source:clone(excerpt)}
 p.materials.unshift(m);getSelection()?.removeAllRanges();save();sidebar();notify('已存入阅读材料')
}
