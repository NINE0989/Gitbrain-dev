const quiet=matchMedia('(prefers-reduced-motion:reduce)');
const glide={duration:290,easing:'cubic-bezier(.21,.81,.36,1)'};
let lastPanel;
function entrance(){
 const mode=u.graph?'graph':u.panel?'explore':'read';
 if(!quiet.matches&&mode!==lastPanel){
  const el=q(u.graph?'.graph':u.panel?'#explore':'.center');
  el?.animate([{opacity:.35,transform:'translateY(5px)'},{opacity:1,transform:'none'}],glide)
 }
 lastPanel=mode
}
function syncPane(){
 const app=$('app');app.classList.toggle('slim',paneWidth()<520);
 app.classList.toggle('tiny',paneWidth()<375)
}
function flight(from,to,label){
 const dest=q(to),start=q(from);
 if(quiet.matches||!dest)return;
 dest.animate([{boxShadow:'0 0 0 3px #7e79ff88'},{boxShadow:'0 0 0 0 #7e79ff00'}],{duration:620,delay:150});
 if(!start||mobile())return;
 const a=start.getBoundingClientRect(),b=dest.getBoundingClientRect(),chip=document.createElement('span');
 chip.className='flying';chip.textContent=label;
 chip.style.left=a.left+'px';chip.style.top=a.top+'px';$('app').append(chip);
 const dx=b.left-a.left,dy=b.top-a.top;
 chip.animate([{opacity:0},{opacity:1,transform:'translate(8px,-14px)'},{opacity:1,transform:'translate('+dx*.76+'px,'+(dy*.76-40)+'px)'},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale(.5)'}],{duration:540,easing:'ease-in-out'}).onfinish=()=>chip.remove()
}
function changeDimension(i){
 const old=all('.art path,.art rect');
 u.dim=i;
 for(const fig of all('.figure'))fig.outerHTML=figure();
 if(scene==='figure')showFigure();
 if(!quiet.matches)all('.art path,.art rect').forEach((el,n)=>{
   const src=old[n];if(!src)return;
   const keys=el.tagName==='rect'?['height','y']:['d'];
   for(const key of keys){
    const prev=src.getAttribute(key),next=el.getAttribute(key);
    if(prev===next)continue;
    const a=document.createElementNS('http://www.w3.org/2000/svg','animate');
    Object.entries({attributeName:key,from:prev,to:next,dur:'0.38s'}).forEach(([k,v])=>a.setAttribute(k,v));el.append(a);a.beginElement()
   }
 });
 q('[data-do="dim:'+i+'"]',scene==='figure'?$('dialog'):$('sheet'))?.focus({preventScroll:true})
}
function revealTray(){
 const el=$('tray');if(!el)return;
 el.scrollIntoView({block:'nearest'});
 if(!quiet.matches)el.animate([{opacity:0,transform:'translateY(-7px)'},{opacity:1,transform:'none'}],glide)
}
function grab(id,target=''){
 const n=nd(id),a=getA(n);if(!a?.complete)return;
 if(target)u.dropTarget=target;
 const text=u.take?.aid===a.id&&[a.text,a.extra,a.text+'\n'+a.extra].some(v=>v.includes(u.take.text))?u.take.text:a.extract;
 u.take=null;closeFly();
 addMaterial(text,n)
}
function stitch(hand=false){
 const d=current(),items=clone(checked());if(!items.length||d.lock||!sync())return;
 const b=block(u.dropTarget||u.sel?.bid||d.blocks[0].id);
 if(!b)return toast('原段已删除，请重新选位置');
 if(d.proposal)return plan('tray');
 u.plan={kind:'tray',items,bid:b.id,n:version(d).n,range:'all',method:hand?'hand':'auto',rev:d.rev};
 make()
}
function takeToHost(){
 if(dirty(current())||version(current()).n!==cache.exportN)return exportView();
 const value=exportText();
 if(host){
  if(!host.append(value))return toast('当前宿主无法插入，请用复制。');
  closeDialog();return toast('已放入会话输入框，尚未发送')
 }
 closeDialog();rememberInput();u.panel='ask';u.q=[u.q,value].filter(Boolean).join('\n\n');rememberInput();persist();render();$('prompt').focus()
}

function reviewHost(value=''){
 if(host)return host.receive({text:value,source:'手动粘贴'});

 modal('摘到笔记',note('只把本次选中的文字放进当前笔记的候选区。可先删去不需要的部分。')+
 '<textarea rows="5" id="hostExcerpt" placeholder="粘贴想保留的原句">'+E(value)+'</textarea>'+box(E(current()?.title||'新笔记')),foot('clipHere','放入候选区'))
}
function clipHere(){
 const text=$('hostExcerpt').value;if(!text.trim())return toast('需要一段文字');
 closeDialog();
 if(!current()){const d=createDoc('未命名笔记','');db.docs.unshift(d);switchTo(d)}
 addMaterial(text,null,'dsh · 手选原文')
}
root.addEventListener('pointerdown',e=>{
 if(u.fly==='selection'&&!e.target.closest('#fly')){u.take=null;closeFly()}
});
let dragging='';
root.addEventListener('dragstart',e=>{
 const pick=e.target.closest('.pick');if(!pick)return;
 dragging=pick.dataset.do.split(':')[1];e.dataTransfer.setData('text/x-gitbrain',dragging);$('app').classList.add('aim')
});
root.addEventListener('dragover',e=>{
 if(!dragging)return;
 const target=e.target.closest('.edit');
 if(target){e.preventDefault();q('.edit.dropTo')?.classList.remove('dropTo');target.classList.add('dropTo')}
});
function clearDrag(){
 dragging='';$('app').classList.remove('aim');q('.edit.dropTo')?.classList.remove('dropTo')
}
root.addEventListener('dragend',clearDrag);
root.addEventListener('drop',e=>{
 const target=e.target.closest('.edit');if(!dragging||!target)return;
 e.preventDefault();const id=dragging;clearDrag();grab(id,target.dataset.b)
});
function hostPrompt(text){
 modal('继续追问',note('以下文字会追加到 dsh 的输入框，发送前可以继续修改。')+'<textarea rows="5" id="hostAsk">'+E(text)+'</textarea>',foot('doHostPrompt','放入输入框'))
}
function insertPrompt(){
 const text=$('hostAsk').value;if(!text.trim())return toast('请填写文字');
 if(!host.append(text))return toast('暂时无法放入输入框，请手动复制。');
 closeDialog();return toast('已放入会话，等待你发送')
}
let linkFrame=0;
function scheduleLinks(){
 if(!host&&!linkFrame)linkFrame=requestAnimationFrame(drawLinks)
}
function drawLinks(){
 linkFrame=0;const svg=$('links');if(!svg)return;
 if(mobile()||!u.tray||u.chatOnly){svg.innerHTML='';return}
 const l=$('queryScroll').getBoundingClientRect(),r=$('sheet').getBoundingClientRect(),paper=$('tray')?.getBoundingClientRect();
 if(!paper)return;
 const lines=current().tray.map((t,i)=>{
  const source=q('[data-n="'+t.nid+'"] .excerpt'),target=q('[data-index="'+i+'"] .stamp');
  if(!source||!target||getA(nd(t.nid))?.id!==t.aid)return '';
  const a=source.getBoundingClientRect(),b=target.getBoundingClientRect(),x=l.right-24,y=a.bottom-6,X=paper.left,Y=b.top+b.height/2;
  if(y<=l.top||y>=l.bottom||Y<=Math.max(paper.top,r.top)||Y>=Math.min(paper.bottom,r.bottom))return '';
  const color=getComputedStyle(source).getPropertyValue('--edge');
  const start=Math.min(x,source.getClientRects()[source.getClientRects().length-1].right+10);
  return '<g stroke="'+color+'" fill="none" opacity="'+(t.on?'.87':'.52')+'"><path d="M'+start+' '+y+' H'+x+'" opacity=".46" stroke-dasharray="2 4"/><path d="M'+x+' '+y+' C'+(x+46)+' '+y+' '+(X-44)+' '+Y+' '+X+' '+Y+'" stroke-width="1.6" '+(t.on?'':'stroke-dasharray="3 4"')+'/><circle cx="'+x+'" cy="'+y+'" r="4" fill="white" stroke-width="2"/><circle cx="'+X+'" cy="'+Y+'" r="3" fill="'+color+'"/></g>'
 }).join('');
 if(linksCache!==lines||svg.innerHTML===''){svg.innerHTML=lines;linksCache=lines}
}
let linksCache='';
root.addEventListener('scroll',scheduleLinks,true);
root.addEventListener('pointermove',()=>{if(drag)scheduleLinks()});
