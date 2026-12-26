function compute(){
 let pos={},blocks=[]
 const add=(n,x,y)=>{const el=paper(n.id);const r={x,y,w:el.offsetWidth,h:el.offsetHeight};blocks.push(r);pos[n.id]=r}
 for(const n of p.nodes)if(n.fixed)add(n,n.fixed.x,n.fixed.y)
 if(!root().fixed)add(root(),0,0)
 for(const parent of [...p.nodes].sort((a,b)=>depth(a)-depth(b))){
  const r=pos[parent.id],el=paper(parent.id)
  const rect=el.getBoundingClientRect(),z=rect.width/el.offsetWidth
  function anchor(n){
   const section=$('[data-part="'+n.section+'"]',el),heading=section&&$('h2 span',section),paragraph=section&&$('p',section)
   let line=heading?.getClientRects()[0]||paragraph?.getClientRects()[0],left=0
   if(n.field!=='name'&&n.quote&&paragraph?.offsetWidth&&paragraph.firstChild?.nodeType===3){
    const at=n.at??-1
    if(at>=0&&paragraph.firstChild.data.slice(at,at+n.quote.length)===n.quote){
     const range=new Range();range.setStart(paragraph.firstChild,at);range.setEnd(paragraph.firstChild,at+n.quote.length);line=range.getClientRects()[0];left=r.w
    }
   }
   if(n.quote&&!left&&paragraph?.offsetWidth)line=heading?.getClientRects()[0]||$('h1',el).getClientRects()[0]
   if(!line)return {y:el.offsetHeight/2,x:r.w}
   return {y:(line.top+line.height/2-rect.top)/z,x:left||Math.min(r.w-8,(line.right-rect.left)/z+12)}
  }
  let floor=-Infinity
  const children=kids(parent).map(n=>({n,a:anchor(n)})).sort((a,b)=>a.n.section-b.n.section||a.a.y-b.a.y||Number(b.n.field==='name')-Number(a.n.field==='name')||(a.n.at||0)-(b.n.at||0))
  children.forEach(({n,a},i)=>{
   const e=paper(n.id),h=e.offsetHeight,entry=overview||n.fold?h/2:$('h1',e).offsetTop+$('h1',e).offsetHeight/2
   if(!n.fixed){
    let x=r.x+r.w+86,y=r.y+a.y-entry
    if(children[i+1]&&a.y+h+30>children[i+1].a.y)y-=22
    y=Math.max(y,floor)
    for(const b of [...blocks].sort((a,b)=>a.y-b.y))if(b.x+b.w+12>x&&b.x<x+e.offsetWidth+12&&y+h+32>b.y&&y<b.y+b.h+32)y=b.y+b.h+32
    add(n,x,y);floor=y+h+32
   }
   Object.assign(pos[n.id],{entry,a})
  })
 }
 return pos
}
function paint(){
 lines.innerHTML=''
 for(const n of p.nodes){
  const r=positions[n.id],el=paper(n.id)
  el.style.transform=`translate(${r.x}px,${r.y}px)`
  if(!n.parent)continue
  const b=positions[n.parent],reverse=r.x<b.x
  const x=b.x+(reverse?0:b.w),y=b.y+r.a.y,end=r.x+(reverse?r.w:0),ey=r.y+r.entry,mid=(x+end)/2,stem=reverse?x:b.x+r.a.x
  lines.insertAdjacentHTML('beforeend',`<g class="${hot===n.id?'hot':''}"><path class="edge" d="M${x} ${y} C${mid} ${y},${mid} ${ey},${end} ${ey}"/><path d="M${stem} ${y}H${x}" class="stem"/><circle class="dot" cx="${stem}" cy="${y}" r="3"/><circle class="port" cx="${end}" cy="${ey}" r="4"/></g>`)
 }
}
function arrange(fit=false,instant=false){
 if(!p||p.view!=='explore'||!board?.isConnected)return
 cancelAnimationFrame(anim)
 const last=positions,next=compute(),start=performance.now()
 if(fit)frame(next)
 const step=now=>{
  const t=instant||!motion()?1:1-(1-clamp((now-start)/245,0,1))**3
  positions={}
  for(const k in next){
   const a=last[k]||next[k],b=next[k]
   positions[k]={...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
  }
  paint()
  if(t<1)anim=requestAnimationFrame(step)
 }
 step(start);highlight()
}
function camera(){
 p.cam={scale,offset:{...offset}};defer()
 scene.style.transform=`translate(${offset.x}px,${offset.y}px) scale(${scale})`
 if($('#scale'))$('#scale').textContent=Math.round(scale*100)+'%'
}
function frame(pos,force=false){
 const rs=Object.values(pos),x=Math.min(...rs.map(r=>r.x)),y=Math.min(...rs.map(r=>r.y)),w=Math.max(...rs.map(r=>r.x+r.w))-x,h=Math.max(...rs.map(r=>r.y+r.h))-y
 const area=board.clientHeight-(innerWidth<701?12:85)
 scale=Math.min(1,(board.clientWidth-(innerWidth<701?26:72))/w,(area-32)/h)
 if(!force&&innerWidth<=700&&scale<.64&&!overview){scale=Math.min(1,(board.clientWidth-24)/rs[0].w);offset={x:12-x*scale,y:20-y*scale}}
 else offset={x:(board.clientWidth-w*scale)/2-x*scale,y:(area-h*scale)/2+10-y*scale}
 camera()
}
function zoom(z,x=board.clientWidth/2,y=board.clientHeight/2){
 z=clamp(z,.06,2)
 offset={x:x-(x-offset.x)*z/scale,y:y-(y-offset.y)*z/scale};scale=z;camera()
}
function wheel(e){
 floating.innerHTML=""
 e.preventDefault()
 if(e.ctrlKey||e.metaKey||(!e.target.closest('.paper')&&Math.abs(e.deltaY)===100)){
  const r=board.getBoundingClientRect();zoom(scale*Math.exp(-e.deltaY*.002),e.clientX-r.x,e.clientY-r.y)
 }else{offset.x-=e.deltaX;offset.y-=e.deltaY;camera()}
}
function startDrag(e){
 if(e.button!==0||e.target.closest('button,input'))return
 const el=e.target.closest('.paper'),n=el&&byId(el.dataset.id)
 if(n&&(mode||e.shiftKey&&e.target.closest('.grip'))){e.preventDefault();toggle(n.id);return}
 if(n&&!e.target.closest('.grip,.resize')){if(e.pointerType!=='touch'||e.target.closest('[contenteditable]'))return;pan=true}else pan=false
 e.preventDefault();board.setPointerCapture(e.pointerId)
 drag={n:pan?null:n,x:e.clientX,y:e.clientY,o:{...offset},orig:n&&positions[n.id],resize:e.target.matches('.resize')}
}
window.addEventListener('pointermove',e=>{
 if(!drag)return
 const {n,x,y,o,orig,resize}=drag,dx=e.clientX-x,dy=e.clientY-y
 if(!n){offset={x:o.x+dx,y:o.y+dy};camera();return}
 if(Math.abs(dx)+Math.abs(dy)<3)return
 if(resize){n.width=clamp(orig.w+dx/scale,325,980);paper(n.id).style.width=n.width+'px'}
 else n.fixed={x:orig.x+dx/scale,y:orig.y+dy/scale}
 arrange(false,true)
})
function stopDrag(){if(drag?.n)save(false);drag=null}
window.addEventListener('pointerup',stopDrag)
window.addEventListener('pointercancel',stopDrag)

function renderPaper(n,i){
 const child=!!n.parent,isMine=n.kind==='thought',w=n.width||(innerWidth<600?339:child?424:550)
 const label=child?(isMine?'我的想法':'分支 '+String(i).padStart(2,'0')):'阅读原文'
 const extra=child?ib('origin:'+n.id,'back','回到原句'):ib('view:read','book','返回阅读')
 return `<div class="paper ${child?'child':'parent'} ${n.fold?'folded':''} ${overview?'overview':''} ${sel.includes(n.id)?'selected':''}" data-id="${n.id}" id="n${n.id}" style="width:${w}px">
 <div class="grip"><span class="handle">${handle}</span><div class="byline">${icon(isMine?'pen':child?'branch':'page',16)}${label}</div><span class="compact">${esc(n.title)}</span><span class="count">${count(n)}</span>
 ${extra+ib('pick:'+n.id,sel.includes(n.id)?'check':'compare',mode?'选择节点':'选择与比较')+ib('more:'+n.id,'menu','节点操作')+ib('fold:'+n.id,'down',n.fold?'展开节点':'收起节点','fold')}</div>
 <article><h1>${esc(n.title)}</h1>
 ${n.quote?`<button class="citation" data-a="origin:${n.id}">${icon('quote',14)}<span class="ellipsis">${esc(short(n.quote,48))}</span></button>`:''}
 ${n.turns?.length>1?btn('log:'+n.id,'查看 '+n.turns.length+' 轮讨论','chat','seeThread'):''}
 ${n.parts.map((v,j)=>`<section class="${v.fold?'off':''}" data-part="${j}">
 ${v.name?`<h2>${ib('part:'+n.id+':'+j,'down','折叠或展开章节','twist')}<span class="${kids(n).some(c=>c.section===j&&!c.quote)?'mark':''}">${esc(v.name)}</span></h2>`:''}
 <p ${isMine?'contenteditable="plaintext-only"':''}>${esc(v.text)}</p></section>`).join('')}
 ${child?`<div class="branchActions">${btn('idea:'+n.id,'记下判断','pen')+btn('toWrite:'+n.id,'写入文稿','penbox')}</div>`:''}</article>
 <form data-node="${n.id}">${ib('idea:'+n.id,'plus','添加想法')}<input aria-label="继续追问" placeholder="继续追问，或换个方向…" value="${esc(n.input||'')}">${ib('askNode:'+n.id,'up','追问并展开')}</form>
 <div class="resize"></div></div>`
}
function explore(opts={},from){
 const previous=p.cam
 $('#work').innerHTML=`<div id="board"><div id="scene"><svg id="lines"></svg>${p.nodes.map(renderPaper).join('')}</div></div><div id="tools"></div>`
 board=$('#board');scene=$('#scene');lines=$('#lines')
 scale=previous?.scale||1;offset=previous?.offset?{...previous.offset}:{x:0,y:0}
 tools();camera();arrange(false,true)
 if(opts.target)centerNode(opts.target,opts.pair,opts.y)
 else if(!previous||opts.fit)frame(positions)
 if(from&&motion()){
  const el=paper(root().id),r=el.getBoundingClientRect()
  const dx=(from.x-r.x+from.width/2-r.width/2)/scale,dy=clamp((from.y-r.y)/scale,-80,80)
  el.animate([{translate:dx+'px '+dy+'px',opacity:.64},{translate:'0 0',opacity:1}],{duration:330,easing:ease})
  for(const el of all('.child',scene))el.animate([{opacity:0,translate:'-32px 0'},{opacity:1,translate:'0 0'}],{duration:350,delay:70,fill:'backwards',easing:ease})
  lines.animate([{opacity:0},{opacity:1}],{duration:300,delay:100,fill:'backwards'})
 }
 board.onwheel=wheel;board.onpointerdown=startDrag
 observer=new ResizeObserver(()=>{if(!drag)arrange()})
 all('.paper').forEach(el=>observer.observe(el))
}
function centerNode(k,pair=false,y=228){
 const n=byId(k),r=positions[k],b=positions[n?.parent]
 if(!n||!r)return
 hot=k;p.hot=k;sidebar();highlight();paint()
 const W=board.clientWidth,H=board.clientHeight
 if(pair&&b&&W>690&&r.x>b.x){
  const width=r.x+r.w-b.x
  scale=Math.min(1,(W-52)/width)
  const top=Math.min(b.y+r.a.y,r.y+r.entry),bottom=Math.max(b.y+r.a.y,r.y+r.entry)
  const tail=Math.min(r.h-r.entry,Math.max(205,H*.55))
  scale=Math.min(scale,Math.max(.84,(H-155)/(bottom-top+tail)))
  let ty=clamp(y-board.getBoundingClientRect().top,80,H-160)
  ty=Math.min(ty,Math.max(72,H-77-(bottom-top+tail)*scale))
  offset={x:(W-width*scale)/2-b.x*scale,y:ty-top*scale}
  const lift=20-(b.y*scale+offset.y)
  if(lift>0&&lift<72&&(r.y+r.h)*scale+offset.y+lift<=H-70)offset.y+=lift
  if((bottom-top)*scale>H-160)offset.y=H*.36-(r.y+r.entry)*scale
 }else{
  scale=Math.min(1,(W-30)/r.w);offset={x:(W-r.w*scale)/2-r.x*scale,y:Math.min(55,H*.08)-r.y*scale}
 }
 camera()
}
function tools(){
 $('#tools').innerHTML=mode?`<div class="pillbar"><span>已选 ${sel.length} 项</span>${btn('groupNew','分组','layers')+btn('compare','比较','compare')+btn('statement','记下判断','pen')+btn('writeSelected','写入文稿','penbox','primary')+ib('cancel','close','退出多选')}</div>`:
 `<div class="modes">${btn('multi','多选','compare')+btn('overview',overview?'返回正文':'标题概览','layers')+btn('thought','记想法','pen')+(returning?btn('resumeWrite','返回写作','back'):'')}</div>
 <div class="zoom">${ib('minus','minus','缩小')}<button data-a="reset" id="scale">${Math.round(scale*100)}%</button>${ib('plus','plus','放大')}<button id="fit" data-a="fit">${icon('focus',16)}全览</button></div>`
}
function highlight(){
 if(!p||!scene?.isConnected)return
 const ranges=[],active=[]
 for(const el of all('.paper',scene)){
  el.classList.toggle('hot',hot===el.dataset.id)
  all('h2',el).forEach(t=>t.classList.remove('hot'))
 }
 for(const n of p.nodes.slice(1)){
  const s=$('[data-part="'+n.section+'"]',paper(n.parent));if(!s)continue
  const r=spanFor($(n.field==='name'?'h2 span':'p',s),{at:n.at,text:n.quote})
  if(r)(n.id===hot?active:ranges).push(r)
  else if(n.id===hot)$('h2',s)?.classList.add('hot')
 }
 if(CSS.highlights){CSS.highlights.set('saved',new Highlight(...ranges));CSS.highlights.set('focusQuote',new Highlight(...active))}
}
function refreshBoard(fit=false){
 observer?.disconnect();closeDock()
 for(const [i,n] of p.nodes.entries()){
  const el=paper(n.id)
  if(el)el.outerHTML=renderPaper(n,i)
  else scene.insertAdjacentHTML('beforeend',renderPaper(n,i))
 }
 tools();arrange(fit);sidebar()
 all('.paper').forEach(el=>observer.observe(el));save(false)
}
function toggle(k){
 mode=true;sel=sel.includes(k)?sel.filter(v=>v!==k):[...sel,k]
 refreshBoard()
}
function compare(){
 const items=selection()
 if(items.length<2)return notify('请选择两条或更多思路')
 const terms=items.map(n=>new Set((n.title+simple(n)).match(/读者|原文|取舍|阅读|问题|用户|摘录|画布|插件|思考|作者|实验|Web/g)||[]))
 const common=[...terms[0]].filter(k=>terms.every(row=>row.has(k)))
 popup('比较思路',`<div class="quote">${common.length?'共同关注 · '+common.join('、'):'这几条思路分别能解释什么？哪些地方需要进一步核对？'}</div><div class="compare">${items.map((n,i)=>`<div><h4>${esc(n.title)}</h4><div class="text">${esc(simple(n))}</div><small>${esc([...terms[i]].filter(t=>!common.includes(t)).join('、')||'来自 '+(byId(n.parent)?.title||'原文'))}</small></div>`).join('')}</div>
 <label>我的判断</label><textarea id="judgment" rows="3" placeholder="我更认同哪一点？为什么？">${esc(p.comparison||'')}</textarea>`,btn('record','保存为观点','check')+btn('writeJudgment','写入文稿','penbox','primary'),true)
 $('#judgment').oninput=e=>{p.comparison=e.target.value;defer()}
}
function statement(){
 if(!sel.length)return notify('先选择要整理的内容')
 popup('记下判断',`<div class="quote">${selection().map(n=>esc(n.title)).join(' · ')}</div><textarea class="autofocus" id="judgment" rows="4" placeholder="写下你的判断和依据">${esc(p.comparison||'')}</textarea>`,btn('record','保存为观点','check','primary'))
}
function recordStatement(write){
 const text=$('#judgment').value.trim()
 if(!text){if(write)return propose(selection().map(refFor));return $('#judgment').focus()}
 const n=node(short(text,25),[['',text]],sel[0],0)
 n.kind='thought';n.sources=[...sel];p.nodes.push(n)
 p.decisions.unshift({id:id(),title:text,why:selection().map(v=>v.title).join(' · '),time:Date.now(),targets:[...sel],thought:n.id})
 p.comparison='';save();dialog.close()
 const refs=[refFor(n),...selection().map(refFor)]
 mode=false;sel=[];hot=n.id;refreshBoard()
 if(write)propose(refs,text)
 else{centerNode(n.id,true);notify('已保存为个人观点')}
}
function askNode(n){
 const q=n.input?.trim()
 if(!q){$('input',paper(n.id)).focus();return}
 const t={id:id(),node:n.id,text:'',section:n.parts.length-1,turns:[{q,a:respond(q,simple(n),n.turns||[])}]}
 n.input='';p.threads.push(t);branchFrom(t)
}
app.addEventListener('submit',e=>{if(e.target.dataset.node){e.preventDefault();askNode(byId(e.target.dataset.node))}})
app.addEventListener('input',e=>{
 const el=e.target.closest('.paper');if(!el)return
 const n=byId(el.dataset.id)
 if(e.target.matches('form input'))n.input=e.target.value
 else if(e.target.matches('p')){n.parts[0].text=e.target.innerText;const note=p.notes.find(t=>t.branch===n.id);if(note)note.comment=n.parts[0].text;const decision=p.decisions.find(t=>t.thought===n.id);if(decision)decision.title=n.parts[0].text;$('.count',el).textContent=count(n);arrange()}
 save()
})
app.addEventListener('pointermove',e=>{
 if(!e.movementX&&!e.movementY)return
 if(!p||p.view!=='explore'||drag||mode)return
 const el=e.target.closest('.paper')
 if(!el||!positions[el.dataset.id])return
 let n=byId(el.dataset.id)
 const part=e.target.closest('section')
 if(part)n=kids(n).find(c=>c.section===+part.dataset.part)||n
 if(n.parent&&hot!==n.id){hot=n.id;highlight();paint()}
})
