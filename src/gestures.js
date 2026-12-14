let spaceHeld=false
function local(e){const r=world.getBoundingClientRect();return {x:e.clientX-r.x,y:e.clientY-r.y}}
const toWorld=p=>({x:(p.x-view.x)/view.z,y:(p.y-view.y)/view.z})
const textSelection=()=>root.getSelection?.()||window.getSelection()
function pickedText(){
 const s=textSelection()
 if(!s?.rangeCount||s.isCollapsed||!s.toString().trim())return null
 const r=s.getRangeAt(0),a=r.startContainer.parentElement?.closest('.part'),b=r.endContainer.parentElement?.closest('.part')
 if(!a||a!==b)return null
 const before=r.cloneRange();before.selectNodeContents(a);before.setEnd(r.startContainer,r.startOffset)
 return {id:a.closest('article').dataset.node,part:a.dataset.part,text:s.toString(),start:before.toString().length}
}
const line=(p,q)=>$('#thread').innerHTML=`<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`
function stopGesture(cancel=false){
 const t=gesture;gesture=null
 if(!t)return
 if(board.hasPointerCapture(t.pid))board.releasePointerCapture(t.pid)
 if(cancel&&t.before){g=t.before.g;view=t.before.view;paint()}
 $('#box').hidden=true;$('#thread').innerHTML='';world.classList.remove('drawing')
 all('.hot').forEach(x=>x.classList.remove('hot'))
}
on(board,'pointerdown',e=>{
 if(inline&&inline.edit.contains(e.target))return
 if(!dialog.hidden){hide();return}
 if(e.target.closest('[data-cmd]')||e.button===2)return
 if(!pop.hidden){hide();return}
 if(!e.target.closest('.part'))board.focus({preventScroll:true})
 const el=e.target.closest('[data-node]'),a=e.target.closest('[data-group]'),id=el?.dataset.node,p=local(e)
 const edge=e.target.closest('[data-edge]')?.dataset.edge
 const plus=e.ctrlKey||e.metaKey||e.shiftKey
 const type=e.button===1||spaceHeld||tool==='pan'?'pan':tool==='knife'?'knife':edge?'edge':
 e.target.closest('.port')?'link':e.target.closest('.part')&&!plus?'text':el||a?'move':'box'
 if(type!=='text'){e.preventDefault();textSelection()?.removeAllRanges();if(type!=='move')board.setPointerCapture(e.pointerId)}
 const list=a?members(g.groups.find(x=>x.id===a.dataset.group)):id&&picked().some(n=>n.id===id)?picked():id?[node(id)]:[]
 gesture={type,p,pid:e.pointerId,id,edge,plus,group:a?.dataset.group,part:e.target.closest('.part')?.dataset.part,reverse:e.target.matches('.in'),initial:{...view},
  origins:list.map(n=>({n,x:n.x,y:n.y})),moved:false,before:type==='move'?record():null}
 if(type==='link')world.classList.add('drawing')
})
on(board,'pointermove',e=>{
 const t=gesture;if(!t||e.pointerId!==t.pid||t.type==='text')return
 const q=local(e),p=t.p,dx=q.x-p.x,dy=q.y-p.y
 if(!t.moved&&Math.hypot(dx,dy)<4)return
 if(!t.moved&&t.type==='move'&&e.buttons)board.setPointerCapture(t.pid)
 t.moved=true
 if(t.type==='pan'){view.x=t.initial.x+dx;view.y=t.initial.y+dy;transform()}
 if(t.type==='move'){
  for(const {x,y,n} of t.origins){
   n.x=x+dx/view.z;n.y=y+dy/view.z
   const el=elOf(n);if(el)el.style.transform=`translate(${n.x}px,${n.y}px)`
  }
  for(const a of g.groups){
   const el=$('[data-group="'+a.id+'"]')
   if(el)el.outerHTML=cluster(a)
  }
  draw()
 }
 if(t.type==='knife'||t.type==='link')line(p,q)
 if(t.type==='knife'){
  const a=toWorld(p),b=toWorld(q)
  t.hits=[...endpoints].filter(([,pts])=>Logic.intersect(a.x,a.y,b.x,b.y,pts)).map(([id])=>id)
  all('.link').forEach(el=>el.classList.toggle('hot',t.hits.includes(el.dataset.edge)))
 }
 if(t.type==='box'){
  const box=$('#box');box.hidden=false
  const x=Math.min(p.x,q.x),y=Math.min(p.y,q.y)
  Object.assign(box.style,{left:x+'px',top:y+'px',width:Math.abs(dx)+'px',height:Math.abs(dy)+'px'})
  const r=box.getBoundingClientRect()
  const inside=el=>{const v=el.getBoundingClientRect();return r.left<v.right&&r.right>v.left&&r.top<v.bottom&&r.bottom>v.top}
  t.items=[]
  for(const n of g.nodes){
   const el=elOf(n);if(!el||!inside(el))continue
   const parts=all('#cell-'+n.id+' .part').filter(inside)
   if(!inside(el.querySelector('h2'))&&parts.length)t.items.push(...parts.map(c=>({id:n.id,part:c.dataset.part})))
   else t.items.push({id:n.id})
  }
  for(const a of g.groups)if(a.folded&&inside($('[data-group="'+a.id+'"]')))t.items.push(...a.members.map(id=>({id})))
  all('.cell').forEach(el=>el.classList.toggle('selected',t.items.some(x=>x.id===el.dataset.node)))
 }
})
function toggleEdges(ids){
 if(!ids?.length)return
 visited=true
 const connected=g.edges.filter(e=>ids.includes(e.id))
 const cut=connected.some(e=>!e.cut)
 const from=resolve().length
 change('',()=>connected.forEach(e=>e.cut=cut))
 const to=resolve().length
 notice((cut?'已断开':'已接回')+(from===to?' · 现有正文保留':' · 本次带上 '+to+' 条'),'undo','撤销')
}
on(window,'pointerup',e=>{
 const t=gesture;if(!t||e.pointerId!==t.pid)return
 const q=local(e);stopGesture()
 if(t.type==='pan'){save();return}
 if(t.type==='edge'){toggleEdges([t.edge]);return}
 if(t.type==='knife'){toggleEdges(t.hits||[t.edge].filter(Boolean));tool='pick';controls();return}
 if(t.type==='link'){
  const end=root.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node]')?.dataset.node
  if(t.moved&&end&&t.id!==end){
   const [a,b]=t.reverse?[end,t.id]:[t.id,end]
   const edge=g.edges.find(x=>x.from===a&&x.to===b)
   if(edge)return edge.cut?toggleEdges([edge.id]):notice('已有这个方向的连线')
   const reverse=g.nodes.indexOf(node(a))>g.nodes.indexOf(node(b))
   const connect=()=>change(reverse?'已加入新引用':'已接入上文',()=>{
    if(reverse)later(node(b))
    g.edges.push(wire(a,b,{shallow:reverse}));sel=[{id:b}];anc=true
   })
   if(reverse)flow('给早先的笔记补充引用？','<p>给「'+E(node(b).title)+'」保留一个新版本。下次提问只补入「'+E(node(a).title)+'」这一条，不继续引入它的上文。原有方向的线会保留。</p>','添加引用',connect)
   else connect()
  }else{select([{id:t.id}]);input.focus()}
  return
 }
 if(t.type==='box'){
  const items=t.items||[]
  select(t.plus?sel.filter(s=>!items.some(x=>x.id===s.id)).concat(items):items,false);return
 }
 if(t.type==='text'){
  const chosen=pickedText()
  if(chosen)return select([chosen],false)
  if(!t.id||Math.hypot(q.x-t.p.x,q.y-t.p.y)>5)return
 }
 if(t.type==='move'&&t.moved){
  undo.push(t.before);if(undo.length>40)undo.shift();redo=[];revision++;paint();save();return
 }
 if(t.group){select(t.origins.map(({n})=>({id:n.id})),false);return}
 if(t.id&&view.z<.55){jump(t.id);return}
 if(t.id)addItem({id:t.id,...(t.part?{part:t.part}:{})},t.plus)
})
on(board,'pointercancel',()=>stopGesture(true))
on(board,'dblclick',e=>{
 if(e.target.closest('button,[data-edge]'))return
 const el=e.target.closest('article')
 if(el){select([{id:el.dataset.node,part:e.target.closest('.part')?.dataset.part}]);inlineEdit(node(el.dataset.node),e.target.closest('.part')?.dataset.part,e.target.matches('.attribute')?'label':'text')}
 else if(!e.target.closest('.group')){select([]);editNode(null,toWorld(local(e)))}
})
on(board,'contextmenu',e=>{
 e.preventDefault()
 const id=e.target.closest('article')?.dataset.node
 if(id){select([{id}]);nodeMenu(id,local(e))}else quick(local(e))
})
on(board,'wheel',e=>{
 if(e.target.closest('.content')?.scrollHeight>e.target.closest('.content')?.clientHeight&&!e.ctrlKey)return
 e.preventDefault()
 const p=local(e)
 if(e.shiftKey||Math.abs(e.deltaX)>2){view.x-=e.deltaX||e.deltaY;view.y-=e.deltaX?e.deltaY:0;transform()}
 else zoom(view.z*Math.exp(-Math.max(-160,Math.min(160,e.deltaY))*.0018),p.x,p.y)
},{passive:false})
on(root,'keydown',e=>{
 if(e.isComposing)return
 if(inline){if(e.key==='Escape'||e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();finishEdit(e.key==='Escape')}return}
 const field=e.target.matches('textarea,input,select'),mod=e.ctrlKey||e.metaKey
 if(e.key==='Escape'){
  e.preventDefault();e.stopPropagation()
  if(!dialog.hidden||!pop.hidden)hide()
  else if(gesture)stopGesture(true)
  else if(busy)busy.abort()
  else if(tool!=='pick'){tool='pick';controls()}
  else if(prior)backView()
  else if(sel.length)select([])
  else if(host)leaveCanvas()
  return
 }
 if(!dialog.hidden||field)return
 if(e.code==='Space'){spaceHeld=true;e.preventDefault()}
 if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();travel(!e.shiftKey)}
 if(mod&&e.key.toLowerCase()==='k'){e.preventDefault();findNode()}
 if(e.key==='Delete'&&sel.length)removeSelected()
 if(e.key==='f'&&!mod){prior=locationRecord();fit()}
 if(e.key==='Enter'&&e.target.dataset.node){select([{id:e.target.dataset.node}]);input.focus()}
})
on(window,'keyup',e=>{if(e.code==='Space')spaceHeld=false})
