const elOf=n=>byId('cell-'+n.id),rect=n=>({x:n.x,y:n.y,w:elOf(n)?.offsetWidth||W,h:elOf(n)?.offsetHeight||215})
const bound=rs=>{
 if(!rs.length)return {x:0,y:0,w:W,h:180}
 const x=Math.min(...rs.map(p=>p.x)),y=Math.min(...rs.map(p=>p.y))
 return {x,y,w:Math.max(...rs.map(p=>p.x+p.w))-x,h:Math.max(...rs.map(p=>p.y+p.h))-y}
}
const tint=n=>n.tone||({note:'blue',ask:'peach',reply:'iris',final:'jade',draft:'gold',clip:'blue'})[n.kind]||'blue'
function groupFor(id){return g.groups.find(a=>a.members.includes(id))}
function skyline(){
 const paths=[]
 for(let i=0;i<38;i++){
  const y=33+i*1.65,angle=i/37
  const hue=218-26*angle
  paths.push('<path d="M-8 '+(62+i*.3)+' Q84 '+(62+i*.25)+' 138 66 C198 '+(66-150*angle)+' 264 '+(94-90*angle)+' 418 '+(18+i*2.7)+'" stroke="hsl('+hue+' 89% 66%)" opacity="'+(.36+angle*.5)+'"/>')
 }
 return '<svg class="horizon" viewBox="0 0 410 128"><defs><radialGradient id="bloom"><stop stop-color="#ffd6a1" stop-opacity=".38"/><stop offset="1" stop-color="#ff944c" stop-opacity="0"/></radialGradient></defs><circle cx="140" cy="66" r="63" fill="url(#bloom)"/><g fill="none" stroke-width=".88">'+paths.join('')+'</g><g fill="none" stroke-width=".9">'+Array.from({length:20},(_,i)=>'<path opacity=".82" stroke="hsl('+(14+i*1.65)+' 98% 70%)" d="M-5 '+(65+i*.34)+' L138 66 Q245 '+(72+i*3.7)+' 414 '+(84+i*1.55)+'"/>').join('')+'</g><circle cx="138" cy="66" r="6" fill="#ffe7b3"/></svg>'
}
function mini(p){
 if(p.type==='rays'&&isOpening())return skyline()
 if(p.type==='rays')return `<svg class="rays" viewBox="0 0 258 73" aria-hidden="true">
 <defs><linearGradient id="sun-${p.id}"><stop stop-color="#9898ff"/><stop offset=".32" stop-color="#52afff"/><stop offset=".58" stop-color="#41dfac"/><stop offset=".77" stop-color="#ffda7b"/><stop offset="1" stop-color="#ff8757"/></linearGradient></defs>
 ${Array.from({length:18},(_,i)=>`<path d="M2 37 Q55 ${26+i*1.2} 108 37 C160 ${38+(i-8)*.4} 166 ${6+i*3.7} 256 ${5+i*3.7}" fill="none" stroke="${['#7b92ff','#69a3ff','#59c9f9','#45d8c5','#ffc264','#ff8866'][Math.floor(i/3)]}" stroke-width="1.4" opacity=".86"/>`).join('')}
 <circle cx="108" cy="37" r="30" fill="none" stroke="url(#sun-${p.id})" stroke-opacity=".6"/><circle cx="108" cy="37" r="5" fill="currentColor"/></svg>`
 if(p.type==='bars'){
  const weights=(p.text.match(/\d+(\.\d+)?/g)||[]).slice(0,12).map(x=>Number(x)).filter(x=>isFinite(x)&&x>0)
  return '<div class="bars">'+weights.map((x,i)=>`<b style="flex:${x};background:var(--${['iris','jade','peach'][i%3]})"></b>`).join('')+'</div>'
 }
 return ''
}
function card(n){
 const candidate=n.addTarget&&node(n.addTarget)
 const parent=candidate&&!candidate.source?.some(r=>r.id===n.id&&r.rev===n.rev)?candidate:null

 const [category,i]=kinds[n.kind]||kinds.note,name=E(n.kind==='final'&&!g.example?'已定稿':n.role||category)
 return `<article id="cell-${n.id}" data-node="${n.id}" class="cell ${tint(n)}" style="transform:translate(${n.x}px,${n.y}px)" tabindex="0" aria-label="${E(n.title)}">
 <div class="meta"><span>${icon(i,15)}${name}</span><time>${day(n.time)}</time><div class="more">${ib('node:'+n.id,'编辑与更多操作','ellipsis')}</div></div>
 <h2>${E(n.title)}</h2>
 <div class="content">${n.parts.map(p=>`<div class="part ${p.type}" data-part="${p.id}" title="单击选取，双击编辑">${mini(p)}${p.label?'<b class="attribute">'+E(p.label)+'</b>':''}${p.type==='todo'?ib('tick:'+n.id+':'+p.id,p.done?'标为未完成':'完成',p.done?'square-check':'square'):''}<span ${p.done?'class="done"':''}>${E(p.text)}</span></div>`).join('')}</div>
 ${n.seed&&isOpening()?btn('sky','那为什么日落又变红了？','git-branch','emerge'):''}
 ${n.kind==='draft'?(parent?btn('addTo:'+n.id+':'+parent.id,'补到原笔记','plus','stamp'):'')+btn('approve:'+n.id,'定稿','check','stamp'):''}
 <button class="port in" title="向这里连线" aria-label="接入上文"></button><button class="port out" title="拖到另一条笔记，或点击继续写" aria-label="从这里继续"></button></article>`
}
const members=a=>a.members.map(node).filter(Boolean)
function cluster(a){
 const r=bound(members(a).map(rect))
 return `<div class="group ${a.folded?'folded':''}" data-group="${a.id}" style="left:${r.x-24}px;top:${r.y-64}px;${!a.folded?'width:'+(r.w+48)+'px;height:'+(r.h+91)+'px':''}"><button data-cmd="fold:${a.id}">${icon(a.folded?'chevron-right':'chevron-down',14)}${E(a.title)} <small>${a.members.length}</small></button>${ib('ungroup:'+a.id,'取消分组','unlink','gpX')}${a.folded?'<p>'+E(members(a).map(n=>n.title).join(' · '))+'</p>':''}</div>`
}
function seedMark(){
 // Trace the same split and reunion that the first question will make.
 const lanes=Array.from({length:34},(_,i)=>{
  const t=i/33, y=44+(t-.5)*20, h=50*Math.sin(Math.PI*t)
  return '<path d="M1 '+y+' C55 '+y+' 60 '+(44-h)+' 108 44 S175 '+(44+h)+' 219 '+y+'" opacity="'+(.2+.35*Math.sin(t*Math.PI))+'"/>'
 }).join('')
 return '<svg class="seed-mark" aria-hidden="true" viewBox="0 0 220 88"><defs><linearGradient id="skyInk" x1="0" x2="1"><stop stop-color="var(--blue)" stop-opacity="0"/><stop offset=".26" stop-color="var(--blue)"/><stop offset=".56" stop-color="var(--iris)"/><stop offset=".8" stop-color="var(--jade)"/><stop offset="1" stop-color="var(--jade)" stop-opacity="0"/></linearGradient></defs><g fill="none" stroke="url(#skyInk)" stroke-width=".78">'+lanes+'</g><circle fill="var(--iris)" cx="108" cy="44" r="3"/></svg>'
}
function paint(){
 world.classList.toggle('opening',!!isOpening())
 $('#title').innerHTML=E(clip(g.title,18))+icon('chevron-down',14)+(g.example?'<small>示例</small>':'')
 $('#cells').innerHTML=g.nodes.filter(n=>!groupFor(n.id)?.folded).map(card).join('')
 if(!g.nodes.length)$('#cells').innerHTML='<div id="empty">'+seedMark()+'<h2>想弄明白什么？</h2><p>'+(host?'从一个问题开始，沿着回答追问，最后合成自己的笔记。':'写下想法，或粘贴一段已有的对话。')+'</p>'+btn('skyStart','看看蓝天和日落的例子','git-branch')+'</div>'
 $('#cells').insertAdjacentHTML('afterbegin',g.groups.map(cluster).join(''))
 $('[data-cmd=undo]').disabled=!undo.length;$('[data-cmd=redo]').disabled=!redo.length
 world.classList.toggle('blank',!g.nodes.length)
 highlight();transform()
}
function highlight(){
 const rows=resolve(),selected=new Set(sel.map(x=>x.id))
 for(const n of g.nodes){
  const el=elOf(n);if(!el)continue
  el.classList.toggle('selected',selected.has(n.id))
  el.classList.toggle('related',rows.some(x=>x.id===n.id))
  for(const p of el.querySelectorAll('.part'))p.classList.toggle('chosen',sel.some(x=>x.id===n.id&&x.part===p.dataset.part))
 }
 all('.group').forEach(el=>el.classList.toggle('selected',members(g.groups.find(a=>a.id===el.dataset.group)).some(n=>selected.has(n.id))))
 draw();controls();navigationHint()
}
const endpoints=new Map()
function edgeRect(n){
 const a=groupFor(n.id);if(!a?.folded)return rect(n)
 const el=$('[data-group="'+a.id+'"]')
 return {x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight}
}
function draw(){
 const edges=[],rows=new Set(resolve().map(x=>x.id)),pairs=new Set(g.edges.map(e=>e.from+'>'+e.to))
 endpoints.clear()
 for(const e of g.edges){
  const a=node(e.from),b=node(e.to)
  if(!a||!b||groupFor(a.id)?.folded&&groupFor(a.id)===groupFor(b.id))continue
  const r=edgeRect(a),s=edgeRect(b),lr=(s.x>=r.x)?1:-1
  let x=lr===1?r.x+r.w:r.x,y=r.y+r.h/2,X=lr===1?s.x:s.x+s.w,Y=s.y+s.h/2
  let dx=Math.max(54,Math.abs(X-x)*.46)*lr
  const twin=pairs.has(e.to+'>'+e.from)
  if(twin){y+=lr*16;Y+=lr*16}
  const knots=[{x,y},{x:x+dx,y},{x:X-dx,y:Y},{x:X,y:Y}]
  if(Math.abs(s.x-r.x)<W*.8){
   const above=s.y>r.y
   x=r.x+r.w/2+(twin?(above?18:-18):0);X=s.x+s.w/2+(twin?(above?18:-18):0)
   y=above?r.y+r.h:r.y;Y=above?s.y:s.y+s.h
   dx=Math.max(38,Math.abs(Y-y)*.44)*(above?1:-1)
   knots.splice(0,4,{x,y},{x,y:y+dx},{x:X,y:Y-dx},{x:X,y:Y})
  }
  const curve=(key,t)=>knots.reduce((v,p,i)=>v+[1,3,3,1][i]*(1-t)**(3-i)*t**i*p[key],0)
  const pts=Array.from({length:25},(_,i)=>({x:curve('x',i/24),y:curve('y',i/24)}))
  endpoints.set(e.id,pts)
  const path=knots.map((p,i)=>(i===0?'M':i===1?'C':' ')+p.x+' '+p.y).join('')
  const m=pts[12],angle=Math.atan2(pts[13].y-m.y,pts[13].x-m.x)*180/Math.PI
  const hue=tint(b.kind==='final'||b.kind==='draft'?a:b)
  edges.push(`<g class="link ${hue} ${e.cut?'cut':rows.has(a.id)&&rows.has(b.id)?'active':''}" data-edge="${e.id}">
  <title>${E(a.title+' → '+b.title+' · '+(e.label?e.label+' · ':'')+(e.cut?'点击重新连接':'点击断开上文'))}</title>
  <path d="${path}" class="track"/><path d="${path}" class="hit"/>
  <circle cx="${x}" cy="${y}" r="4.2"/><circle cx="${X}" cy="${Y}" r="4.2"/>
  ${e.label?'<text x="'+m.x+'" y="'+(m.y-15)+'" text-anchor="middle">'+E(clip(e.label,8))+'</text>':''}
  <g transform="translate(${m.x} ${m.y}) rotate(${angle})"><path class="arrow" d="${e.cut?'M-3 -6L0 6M2 -6L5 6':'M-4 -5L2 0L-4 5'}"/></g></g>`)
 }
 $('#net').innerHTML=edges.join('')
}
function controls(){
 const n=picked(),count=resolve().length,small=sel.some(x=>x.part),selCount=sel.length
 const verbs=selCount>1?btn('merge','合写','git-merge')+btn('group','成组','layers')+ib('tidy','对齐','align-left'):selCount===1?
  (small?btn('split','拆分','split'):btn('lineage','来历','history'))+ib('node:'+n[0].id,'更多操作','ellipsis'):''
 $('#selection').innerHTML=selCount?'<div>'+icon('git-branch',15)+'<strong>'+E(selCount>1?'已选 '+selCount+' 项':clip(sel[0]?.text||(small?n[0].parts.find(p=>p.id===sel[0].part)?.text:n[0].title)||'',16))+'</strong>'+ib('clear','清除选择','x')+'</div><div>'+verbs+'</div>':''
 $('#selection').hidden=!selCount||isOpening()
 $('#commands').innerHTML=ib('add','新建或续写笔记','plus')+
  btn('context',count?'带上 '+count+' 条':'不带上文','layers-2',count?'with':'')+
  btn('mode',mode==='note'?'写笔记':mode==='ai'?'AI 整理':host?'问 AI':'提问',mode==='note'?'pen-line':mode==='ai'?'sparkles':'message-circle','mode')+icon('chevron-down',13)
 input.placeholder=mode==='note'?'写下要留下的内容…':mode==='ai'?'告诉 AI 怎么整理选中的内容…':selCount?'接着问，或说说你想怎么改…':'提一个问题，或输入 / 新建笔记…'
 if(isOpening()&&mode==='ask')input.placeholder=host?'接着问，或让 AI 帮你整理想法…':'试着输入「为什么日落偏红？」'
 if(!g.nodes.length&&mode==='ask')input.placeholder='比如，为什么空调房里也会觉得闷？'
 $('#go').innerHTML=icon(busy?'square':mode==='note'?'check':'arrow-up',20)
 $('#go').setAttribute('aria-label',busy?'停止':mode==='note'?'写入新笔记':'预览问题')
 for(const name of ['knife','pan','pick'])$('[data-cmd='+name+']').classList.toggle('on',tool===name)
 board.dataset.tool=tool
}
const locationRecord=()=>({view:{...view},sel:clone(sel),anc})
function backView(){
 if(!prior)return
 view=prior.view;sel=prior.sel.filter(x=>node(x.id)&&(!x.part||node(x.id).parts.some(p=>p.id===x.part)));anc=prior.anc
 prior=null;transform();highlight();save()
}
function navigationHint(){
 const el=$('#guide')
 if(prior)el.innerHTML=btn('backView','回到刚才的位置','corner-up-left')
 else if(!g.nodes.length||g.nodes.some(n=>{const r=edgeRect(n),x=r.x*view.z+view.x,y=r.y*view.z+view.y;return x+r.w*view.z>0&&y+r.h*view.z>55&&x<world.clientWidth&&y<world.clientHeight-90})){el.hidden=true;return}
 else el.innerHTML=btn('fit','找回全部笔记','compass')
 el.hidden=false
}
function transform(){
 space.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.z})`
 const gap=view.z<.43?64:26
 $('#bed').style.backgroundSize=gap*view.z+'px '+gap*view.z+'px'
 $('#bed').style.backgroundPosition=`${view.x}px ${view.y}px`
 $('#zoom').textContent=Math.round(view.z*100)+'%'
 const changed=world.classList.contains('far')!==(view.z<.55)
 world.classList.toggle('far',view.z<.55)
 if(changed)draw()
 navigationHint()
}
function fit(){
 if(!world.clientWidth)return
 if(!g.nodes.length){view={x:world.clientWidth/2-154,y:(world.clientHeight-$('#composer').offsetHeight)/2-80,z:1};transform();return}
 const r=bound([...g.nodes.filter(n=>elOf(n)).map(rect),...all('.group').map(el=>({x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight}))])
 const width=world.clientWidth,height=world.clientHeight,top=width<856?112:76,rest=$('#composer').offsetHeight+42
 const z=Math.max(.045,Math.min(1.2,(width-86)/r.w,(height-top-rest)/r.h))
 view={x:(width-r.w*z)/2-r.x*z,y:top+(height-top-rest-r.h*z)/2-r.y*z,z}
 transform()
}
function center(r,z=view.z){
 view={x:world.clientWidth/2-(r.x+r.w/2)*z,y:(world.clientHeight-$('#composer').offsetHeight)/2+14-(r.y+r.h/2)*z,z};transform()
}
function reveal(n,force=false){
 if(!n)return
 const r=edgeRect(n),{x,y,z}=view
 if(force||z<.56||x+r.x*z<16||x+(r.x+r.w)*z>world.clientWidth-16||y+r.y*z<62||y+(r.y+r.h)*z>world.clientHeight-$('#composer').offsetHeight-22){
  prior=locationRecord();center(r,Math.min(1,Math.max(.74,z),(world.clientWidth-38)/W))
 }
}
function zoom(z,x=world.clientWidth/2,y=world.clientHeight/2){
 z=Math.min(2.5,Math.max(.04,z))
 view.x=x-(x-view.x)*z/view.z;view.y=y-(y-view.y)*z/view.z;view.z=z;transform()
}
function vacant(x,y){
 for(let i=0;i<g.nodes.length+1;i++){
  const occupied=g.nodes.find(n=>n.x<x+W+34&&n.x+W+34>x&&n.y<y+225&&n.y+rect(n).h+36>y)
  if(!occupied)break
  y=occupied.y+rect(occupied).h+65
 }
 return {x,y}
}
function nextPoint(){
 const parents=picked(),r=bound(parents.map(edgeRect))
 return parents.length?vacant(r.x+r.w+108,r.y+r.h/2-104):vacant((board.clientWidth/2-view.z*W/2-view.x)/view.z,(board.clientHeight*.43-view.y)/view.z-104)
}

function animateChange(before){
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return
 const old=new Map(before.g.nodes.map(n=>[n.id,n]))
 const wires=new Set(before.g.edges.map(e=>e.id))
 for(const line of all('.link')){
  if(wires.has(line.dataset.edge))continue
  const path=line.querySelector('.track'),length=path.getTotalLength()
  path.animate([{strokeDasharray:length+' '+length,strokeDashoffset:length},{strokeDasharray:length+' '+length,strokeDashoffset:0}],{duration:420,easing:'ease-out'})
 }
 for(const n of g.nodes){
  const el=elOf(n)
  if(!el)continue
  if(old.has(n.id)&&!before.g.groups.some(a=>a.folded&&a.members.includes(n.id))){
   const o=old.get(n.id)
   if((o.x!==n.x||o.y!==n.y)&&g.nodes.length<100)el.animate([{translate:(o.x-n.x)+'px '+(o.y-n.y)+'px'},{translate:'0 0'}],{duration:290,easing:'cubic-bezier(.2,.7,.2,1)'})
   continue
  }
  const from=g.edges.filter(e=>e.to===n.id).map(e=>old.get(e.from)||node(e.from)).filter(Boolean)
  const sources=from.length?from:[n]
  const duration=390
  for(const s of sources.slice(0,6)){
   const orb=document.createElement('span');orb.className='bud '+tint(s)
   const p=old.has(n.id)?{x:s.x,y:s.y-40}:{x:s.x+W/2,y:s.y+100}
   space.appendChild(orb)
   const anim=orb.animate([{transform:'translate('+p.x+'px,'+p.y+'px) scale(.2)',opacity:0},{opacity:.52,offset:.34},{transform:'translate('+(n.x+W/2)+'px,'+(n.y+100)+'px) scale(2)',opacity:0}],{duration,easing:'cubic-bezier(.2,.54,.33,1)'})
   anim.onfinish=()=>orb.remove()
  }
  el.animate([{opacity:0,scale:.87,borderRadius:'76px',translate:'-12px 0'},{opacity:1,scale:1.025,offset:.8},{opacity:1,scale:1,translate:'0 0'}],{duration,delay:75,fill:'backwards',easing:'ease-out'})
 }
}
