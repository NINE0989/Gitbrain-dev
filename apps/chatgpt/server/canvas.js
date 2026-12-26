import {createElement} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {Icon} from '../../web/src/icons.tsx'
import {progress} from './interactions.jsx'
import { arrange, measurePaper } from '../../web/src/nodeLayout.ts'

const $ = id => document.getElementById(id)
const px = n => n+'px'
const pad = 24
const svg = (name,attrs) => {
  const el=document.createElementNS('http://www.w3.org/2000/svg',name)
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value)
  return el
}

export function canvas(saveLayout,readText) {
  const viewport=$('viewport'), stage=$('stage'), lines=$('lines')
  const papers=new Map()
  const board=viewport.parentElement
  // Render the shared icon set once. Graph redraws only move existing DOM.
  const templates=document.createElement('div')
  const root=createRoot(templates)
  const names=['board','branch','home','focus','down','find','history','save','spark','close','plus','undo','arrow','converge']
  flushSync(()=>root.render(names.map(name=>createElement(Icon,{name,key:name}))))
  function icons(container) {
    for(const slot of container.querySelectorAll('[data-icon]')){
      slot.append(templates.children[names.indexOf(slot.dataset.icon)].cloneNode(true))
      if(slot.title) slot.ariaLabel=slot.title
    }
  }
  icons($('workspace'))
  let active
  function pathTo(id){
    const path=new Set()
    while(papers.has(id) && !path.has(id)){
      path.add(id)
      id=papers.get(id).parent
    }
    return path
  }
  function highlight(id){
    active=id
    const path=pathTo(id)
    for(const edge of lines.children) edge.dataset.active=String(path.has(edge.dataset.child))
    for(const [key,p] of papers) p.el.dataset.linked=String(path.has(key))
    for(const mark of stage.querySelectorAll('[data-branch]')) mark.dataset.active=String(path.has(mark.dataset.branch))
    if(!$('drawer').hidden){
      for(const item of $('drawer').querySelectorAll('[data-key]')){
        item.dataset.path=String(path.has(item.dataset.key))
        item.setAttribute('aria-current',String(item.dataset.key===id))
      }
      $('trail').textContent=[...path].reverse().map(key=>papers.get(key).head.title).join(' › ') || '选择节点定位'
    }
  }
  const rail=$('rail')
  function width(value){
    const size=Math.min(560,Math.max(260,value))
    $('drawer').style.width='min('+size+'px,95%)'
    rail.setAttribute('aria-valuenow',size)
    try{localStorage.setItem('gitbrain:drawer',String(size))}catch{}
  }
  rail.setAttribute('aria-valuemin',260)
  rail.setAttribute('aria-valuemax',560)
  try{width(Number(localStorage.getItem('gitbrain:drawer')) || 340)}catch{width(340)}
  rail.onpointerdown=e=>rail.setPointerCapture(e.pointerId)
  rail.onpointermove=e=>{
    if(rail.hasPointerCapture(e.pointerId))width($('drawer').getBoundingClientRect().right-e.clientX)
  }
  rail.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    width($('drawer').offsetWidth+(e.key==='ArrowLeft'?20:-20))
  }
  function jump(id){
    drawer(false)
    focus(id)
    viewport.focus({preventScroll:true})
  }
  function list(){
    $('list').replaceChildren()
    const query=$('search').value.trim().toLowerCase()
    const children=new Map()
    for(const [id,p] of papers){
      if(p.el.classList.contains('pending'))continue
      if(!children.has(p.parent))children.set(p.parent,[])
      children.get(p.parent).push(id)
    }
    const stack=[['question',0]]
    while(stack.length){
      const [id,depth]=stack.pop()
      for(const child of [...(children.get(id)||[])].reverse())stack.push([child,depth+1])
      const p=papers.get(id)
      const text=p.head.title+' · '+readText(id)
      if(!text.toLowerCase().includes(query))continue
      const item=document.createElement('button')
      item.dataset.key=id
      item.style.paddingLeft=px(8+Math.min(depth,8)*14)
      item.textContent=text.slice(0,160)
      item.title=p.head.title
      item.onclick=()=>jump(id)
      $('list').append(item)
    }
    if(!$('list').childElementCount)$('list').textContent='没有匹配的节点'
    map()
    highlight(active)
  }
  function map(){
    const drawing=svg('svg',{viewBox:'0 0 '+extentX+' '+extentY})
    for(const [id,g] of geometry){
      const parent=geometry.get(g.parent)
      if(parent)drawing.append(svg('line',{x1:parent.x,y1:parent.y+parent.height/2,x2:g.x,y2:g.y+g.height/2}))
    }
    for(const [id,g] of geometry){
      const node=svg('rect',{x:g.x-g.width/2,y:g.y,width:g.width,height:g.height,rx:18,'data-key':id})
      const title=svg('title',{})
      title.textContent=papers.get(id).head.title
      node.append(title)
      node.onclick=()=>jump(id)
      drawing.append(node)
    }
    $('map').replaceChildren(drawing)
  }
  function drawer(show){
    $('drawer').hidden=!show
    $('branches').ariaPressed=String(show)
    $('canvasTab').ariaPressed=String(!show)
    if(show){list();$('search').focus()}
  }
  $('search').oninput=list
  $('branches').onclick=()=>drawer($('drawer').hidden)
  $('find').onclick=()=>drawer(true)
  $('canvasTab').onclick=$('closeDrawer').onclick=()=>drawer(false)
  $('drawer').onkeydown=e=>{if(e.key==='Escape')drawer(false)}
  function titles(on){
    board.classList.toggle('titles',on)
    $('overview').ariaPressed=String(on)
    $('overview').textContent=on?'返回正文':'标题概览'
  }
  $('overview').onclick=()=>{titles(!board.classList.contains('titles'));$('fit').click()}
  $('auto').onclick=async()=>{await saveLayout();$('fit').click()}
  // Extra scroll space makes even a small board draggable in any direction.
  // Only the camera moves; saved positions stay in unscaled board coordinates.
  const defaultWidth=id=>id==='question'?320:390
  let marginX=0,marginY=0,extentX=0,extentY=0
  let pan, panningUntil=0
  function project(){
    const width=viewport.clientWidth,height=viewport.clientHeight
    if(!width || !height)return
    const dx=Math.round(width*.82),dy=Math.round(height*.82)
    const left=viewport.scrollLeft+dx-marginX,top=viewport.scrollTop+dy-marginY
    marginX=dx
    marginY=dy
    stage.style.left=px(dx)
    stage.style.top=px(dy)
    stage.style.transform='scale('+zoom+')'
    $('space').style.width=px(Math.ceil(extentX*zoom)+2*dx)
    $('space').style.height=px(Math.ceil(extentY*zoom)+2*dy)
    if(left!==viewport.scrollLeft || top!==viewport.scrollTop)viewport.scrollTo(left,top)
    $('scale').textContent=Math.round(zoom*100)+'%'
    window.dispatchEvent(new Event('gitbrain:camera'))
  }
  function scaleTo(next,x=viewport.clientWidth/2,y=viewport.clientHeight/2){
    if(gesture || pan)return
    const old=zoom
    zoom=Math.min(2,Math.max(.15,next))
    const left=(viewport.scrollLeft-marginX+x)*zoom/old-x
    const top=(viewport.scrollTop-marginY+y)*zoom/old-y
    project()
    viewport.scrollTo(marginX+left,marginY+top)
  }
  viewport.addEventListener('wheel',e=>{
    if(!e.deltaY || gesture || pan)return
    const unit=e.deltaMode===1?18:e.deltaMode===2?viewport.clientHeight*.85:1
    const now=performance.now()
    // Board.tsx distinguishes stepped mouse wheels from continuous touchpad input.
    const stepped=e.deltaMode!==0 || (!e.deltaX && now>panningUntil &&
      [100,120,150,200,240,300,360].includes(Math.abs(e.deltaY)))
    if(!e.ctrlKey && !e.metaKey && (!stepped || e.target.closest('.paper') || e.altKey || e.shiftKey)){
      if(!stepped)panningUntil=now+180
      return // Native scroll also preserves textarea, code and math scrolling.
    }
    e.preventDefault()
    const rect=viewport.getBoundingClientRect()
    scaleTo(zoom*Math.exp(-e.deltaY*unit*.002),e.clientX-rect.left,e.clientY-rect.top)
  },{passive:false})
  viewport.onpointerdown=e=>{
    if(pan || gesture || (e.button!==1 && (e.button!==0 || e.target.closest('.paper'))))return
    e.preventDefault()
    viewport.focus({preventScroll:true})
    viewport.scrollTo(viewport.scrollLeft,viewport.scrollTop)
    pan={id:e.pointerId,x:e.clientX+viewport.scrollLeft,y:e.clientY+viewport.scrollTop}
    viewport.classList.add('dragging')
    viewport.setPointerCapture(e.pointerId)
  }
  viewport.onpointermove=e=>{
    if(pan?.id===e.pointerId)viewport.scrollTo(pan.x-e.clientX,pan.y-e.clientY)
  }
  viewport.onlostpointercapture=e=>{
    if(pan?.id!==e.pointerId)return
    pan=null
    viewport.classList.remove('dragging')
  }
  viewport.ondblclick=e=>{if(!e.target.closest('.paper'))$('fit').click()}
  viewport.onkeydown=e=>{
    if(e.target!==viewport || e.ctrlKey || e.metaKey || e.altKey)return
    const id={Home:'origin','0':'fit','+':'in','=':'in','-':'out'}[e.key]
    if(id){e.preventDefault();$(id).click()}
  }
  let layout={}, geometry=new Map(), zoom=1, frame, gesture, first=true
  const schedule=()=>{
    if (!frame) frame=requestAnimationFrame(()=>{frame=0;draw()})
  }
  const resize=new ResizeObserver(schedule)
  resize.observe(viewport)
  document.fonts.ready.then(schedule)
  function draw(fit=false) {
    const measures=new Map()
    for (const [id,p] of papers) {
      const pref=layout[id] || {}
      p.el.style.width=px(pref.width || defaultWidth(id))
      p.body.hidden=!!pref.collapsed || board.classList.contains('titles')
      const count=readText(id).length
      const meter=p.head.querySelector('small')
      if(meter.textContent!==count+' 字') meter.textContent=count+' 字'
      p.fold.title=pref.collapsed?'展开':'收起'
      p.fold.querySelector('span').textContent=p.fold.title
      p.fold.setAttribute('aria-expanded',String(!pref.collapsed))
      p.reset.hidden=!pref.position
      // Measure the intrinsic typeset width before graph layout. Keep very long
      // equations scrollable rather than shrinking below the reading limit.
      for(const math of p.body.querySelectorAll('.math-block .katex-html')){
        const block=math.closest('.math-block')
        if(!block.clientWidth || !math.offsetWidth)continue
        block.classList.remove('wrapped')
        const current=Number(block.style.getPropertyValue('--equation-scale')) || 1
        const ratio=current*(block.clientWidth-3)/math.offsetWidth
        block.classList.toggle('wrapped',ratio<.72)
        if(ratio<current-.002 || ratio>current+.01){
          const next=Math.max(.72,Math.min(1,ratio)).toFixed(3)
          if(Number(next)!==current)block.style.setProperty('--equation-scale',next)
        }
      }
      const reading=p.body.querySelector('.reading')
      const more=p.body.querySelector('.read-more')
      const full=reading.classList.contains('expanded')
      reading.classList.toggle('below',reading.scrollHeight-reading.scrollTop>reading.clientHeight+1)
      more.hidden=p.body.querySelector('.prose').hidden || reading.scrollHeight<=480
      more.textContent=full?'收起长文':'展开全文'
      more.setAttribute('aria-expanded',String(full))
      const m=measurePaper(p.el)
      if(!full && !more.hidden){
        const top=reading.offsetTop
        for(const mark of Object.values(m.marks)){
          mark.offset=Math.min(top+reading.clientHeight,Math.max(top,mark.offset))
        }
      }
      m.entry=p.head.offsetHeight/2
      if (p.body.hidden || p.body.querySelector('.prose').hidden) m.marks={}
      measures.set(id,m)
    }
    const input=[]
    for (const [id,p] of papers) {
      const pos=layout[id]?.position
      const m=measures.get(id), parent=measures.get(p.parent)
      const mark=parent?.marks[id]
      const width=p.el.offsetWidth
      input.push({id,parent:p.parent,auto:!!parent&&!pos,width,height:m.height,
        x:(pos?.x??pad)+width/2,y:pos?.y??pad,entry:m.entry,
        source:mark?.offset??parent?.entry??0,rank:mark?.rank??-1})
    }
    geometry=arrange(input)
    const shift=Math.max(0,...Array.from(geometry.values(),g=>-g.y))
    if (shift) for (const g of geometry.values()) g.y+=shift
    const edges=[]
    let w=0,h=0
    for (const [id,g] of geometry) {
      const {el}=papers.get(id)
      el.style.left=px(g.x-g.width/2)
      el.style.top=px(g.y)
      w=Math.max(w,g.x+g.width/2+pad)
      h=Math.max(h,g.y+g.height+pad)
      const parent=geometry.get(g.parent)
      if (!parent) continue
      const right=g.x>=parent.x?1:-1
      const x=parent.x+right*parent.width/2, y=parent.y+g.source
      const end=g.x-right*g.width/2, bottom=g.y+g.entry
      const bend=right*Math.max(30,Math.abs(end-x)*.5)
      const fallback=g.rank<0 && id!=='answer'
      const color=fallback?'#a6a69a':'#71836a'
      const group=svg('g',{'data-child':id,'data-fallback':fallback})
      group.append(svg('path',{d:'M'+x+' '+y+' C'+(x+bend)+' '+y+' '+(end-bend)+' '+bottom+' '+end+' '+bottom,stroke:color,'stroke-width':2,fill:'none','stroke-dasharray':fallback?'5 4':'none'}))
      for (const [cx,cy] of [[x,y],[end,bottom]]) group.append(svg('circle',{cx,cy,r:4,fill:color}))
      edges.push(group)
    }
    lines.replaceChildren(...edges)
    const initial=first
    if ((fit || first) && viewport.clientWidth && w) {
      zoom=Math.min(1,Math.max(.68,(viewport.clientWidth-12)/w))
      if (fit) zoom=Math.max(.15,Math.min(1,(viewport.clientWidth-84)/w,(viewport.clientHeight-76)/h))
      first=false
    }
    extentX=w
    extentY=h
    if(!$('drawer').hidden)map()
    highlight(active)
    project()
    if(fit){
      const roomX=viewport.clientWidth-84-w*zoom
      const roomY=viewport.clientHeight-76-h*zoom
      viewport.scrollTo(marginX-Math.max(0,roomX/2),marginY-Math.max(0,roomY/2))
    }else if(initial)viewport.scrollTo(marginX,marginY)
    $('count').textContent=papers.size+' 个节点 · '+edges.length+' 条连线'
  }
  function focus(id) {
    if(board.classList.contains('titles')){titles(false);draw()}
    highlight(id)
    const g=geometry.get(id)
    if (!g) return
    zoom=Math.min(1,Math.max(.15,(viewport.clientWidth-96)/g.width))
    project()
    viewport.scrollTo({left:marginX+g.x*zoom-viewport.clientWidth/2,top:marginY+g.y*zoom-pad})
  }
  // Board.tsx pendingReveal keeps the parent visible on wide canvases.
  function reveal(id){
    if(board.classList.contains('titles')){titles(false);draw()}
    const child=geometry.get(id)
    if(!child)return
    drawer(false)
    const parent=geometry.get(child.parent)
    const width=viewport.clientWidth, height=viewport.clientHeight
    let x=child.x,top=child.y
    if(parent && width>=1080 && child.x>parent.x && child.y-parent.y-child.source<height*.4){
      const left=parent.x-parent.width/2,right=child.x+child.width/2
      zoom=Math.min(1,(width-48)/(right-left))
      x=(left+right)/2
      top=(child.y-parent.y+Math.min(240,child.height))*zoom<height-104 ? Math.min(parent.y,child.y) : Math.max(parent.y,child.y-72)
    }else zoom=Math.min(1,(width-48)/child.width)
    draw()
    highlight(id)
    viewport.scrollTo({left:marginX+x*zoom-width/2,top:marginY+top*zoom-pad,
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  function pending(branch){
    const id=branch.request
    add(id,branch.card || branch.node,branch.prompt)
    const p=papers.get(id)
    p.el.classList.add('pending')
    p.el.inert=true
    p.el.setAttribute('aria-busy','true')
    const dispose=progress(p.body.querySelector('.prose'))
    draw()
    reveal(id)
    return ()=>{dispose();remove(id);schedule()}
  }
  function add(id,parent,title) {
    const el=document.createElement('section')
    el.className=parent?'paper child':'paper'
    el.dataset.id=id
    el.innerHTML='<header class="grip"><i class="handle"></i><button class="parent" data-icon="undo" title="定位父节点"></button><strong></strong><small></small><button class="reset" title="自动排布" data-icon="board"></button><button class="center-node" title="居中阅读" data-icon="focus"></button><button class="fold collapse" data-icon="down"><span></span></button></header><div class="body"><div class="reading"><div class="prose document-body"></div></div><button class="read-more" hidden></button><textarea hidden class="source" aria-label="Markdown 源码"></textarea></div><div class="resizer"></div>'
    const head=el.querySelector('header'), body=el.querySelector('.body')
    const reset=head.querySelector('.reset'),fold=head.querySelector('.fold')
    head.querySelector('strong').textContent=title
    icons(el)
    head.querySelector('.parent').hidden=!parent
    head.querySelector('.parent').onclick=()=>focus(parent)
    head.querySelector('.center-node').onclick=()=>focus(id)
    const edge=el.querySelector('.resizer')
    edge.title='拖动调宽，双击恢复默认宽度'
    edge.ondblclick=()=>saveLayout(id,{width:defaultWidth(id)})
    // A camera jump can move a different paper under a stationary pointer.
    // Only actual pointer motion should replace the navigation highlight.
    el.onpointermove=e=>{
      if(pan || gesture || (!e.movementX && !e.movementY))return
      const hovered=e.target.closest('[data-branch]')?.dataset.branch || id
      if(active!==hovered)highlight(hovered)
    }
    if(!parent){
      const heading=document.createElement('div')
      heading.className='title'
      heading.id='title'
      body.prepend(heading)
    }
    head.title=title
    head.querySelector('strong').style.cssText='flex:1;min-width:0'
    body.querySelector('.prose').id=id
    body.lastElementChild.id=id+'-source'
    const reading=body.querySelector('.reading'),more=body.querySelector('.read-more')
    reading.onscroll=()=>{
      reading.classList.toggle('below',reading.scrollHeight-reading.scrollTop>reading.clientHeight+1)
      schedule()
    }
    more.onclick=()=>{
      const full=reading.classList.toggle('expanded')
      if(!full)reading.scrollTop=0
      draw()
      if(!full)focus(id)
    }
    reset.onclick=()=>saveLayout(id,{position:null})
    fold.onclick=()=>saveLayout(id,{collapsed:!layout[id]?.collapsed})
    el.onclick=e=>{
      const mark=e.target.closest('[data-branch]')
      if (mark && window.getSelection()?.isCollapsed) focus(mark.dataset.branch)
    }
    for (const grip of [head,edge]) {
      grip.onpointerdown=e=>{
        if (e.button!==0 || e.target.closest('button') || gesture || $('save').disabled) return
        e.preventDefault()
        const g=geometry.get(id)
        gesture={g,initial:layout[id],left:e.clientX,top:e.clientY}
        grip.setPointerCapture(e.pointerId)
      }
      grip.onpointermove=e=>{
        if (!gesture || !grip.hasPointerCapture(e.pointerId)) return
        const {g,left,top}=gesture
        const dx=(e.clientX-left)/zoom,dy=(e.clientY-top)/zoom
        const clamp=v=>Math.max(0,Math.min(100000,Math.round(v)))
        gesture.patch=grip===head?{position:{x:clamp(g.x-g.width/2+dx),y:clamp(g.y+dy)}}:
          {width:Math.max(280,Math.min(800,Math.round(g.width+dx)))}
        layout[id]={...gesture.initial,...gesture.patch}
        schedule()
      }
      grip.onpointerup=grip.onpointercancel=e=>{
        if (!gesture || !grip.hasPointerCapture(e.pointerId)) return
        const {initial,patch}=gesture
        gesture=undefined
        layout[id]=initial
        schedule()
        if (patch && e.type==='pointerup') saveLayout(id,patch)
      }
    }
    papers.set(id,{parent,el,head,body,reset,fold})
    stage.append(el)
    resize.observe(el)
    resize.observe(body.querySelector('.prose'))
  }
  $('origin').onclick=()=>focus('question')
  $('fit').onclick=()=>draw(true)
  for (const [id,factor] of [['in',1.2],['out',1/1.2],['scale',0]]) {
    $(id).onclick=()=>scaleTo(factor?zoom*factor:1)
  }
  function remove(id) {
    const p=papers.get(id)
    resize.unobserve(p.el)
    resize.unobserve(p.body.querySelector('.prose'))
    p.el.remove()
    papers.delete(id)
  }
  return {add,remove,focus,schedule,reveal,pending,icons,
    reset(){
      first=true
      active=undefined
      $('search').value=''
      drawer(false)
      titles(false)
      viewport.scrollTo(marginX,marginY)
    },
    render(prefs){
      layout={...prefs}
      draw()
      if(!$('drawer').hidden)list()
    }
  }
}
