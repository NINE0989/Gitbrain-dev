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

export function canvas(saveLayout) {
  const viewport=$('viewport'), stage=$('stage'), lines=$('lines')
  const papers=new Map()
  const board=viewport.parentElement
  // Render the shared icon set once. Graph redraws only move existing DOM.
  const templates=document.createElement('div')
  const root=createRoot(templates)
  const names=['board','branch','home','focus','down','find','history','save','spark','close','plus','undo','arrow']
  flushSync(()=>root.render(names.map(name=>createElement(Icon,{name,key:name}))))
  function icons(container) {
    for(const slot of container.querySelectorAll('[data-icon]')){
      slot.append(templates.children[names.indexOf(slot.dataset.icon)].cloneNode(true))
      if(slot.title) slot.ariaLabel=slot.title
    }
  }
  icons($('workspace'))
  let active
  function highlight(id){
    active=id
    for(const edge of lines.children) edge.dataset.active=String(edge.dataset.child===id)
    for(const [key,p] of papers) p.el.dataset.linked=String(key===id)
    for(const mark of stage.querySelectorAll('[data-branch]')) mark.dataset.active=String(mark.dataset.branch===id)
  }
  function list(){
    $('list').replaceChildren()
    const query=$('search').value.trim().toLowerCase()
    for(const [id,p] of papers){
      if(p.el.classList.contains('pending'))continue
      const text=p.head.title+' · '+p.body.querySelector('.tiptap').textContent
      if(!text.toLowerCase().includes(query))continue
      const item=document.createElement('button')
      item.textContent=text
      item.onclick=()=>{drawer(false);focus(id)}
      $('list').append(item)
    }
    if(!$('list').childElementCount)$('list').textContent='没有匹配的节点'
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
  let pan
  viewport.onpointerdown=e=>{
    if(e.button!==0 || e.target.closest('.paper') || e.offsetX>=viewport.clientWidth && e.target===viewport)return
    pan=[e.clientX+viewport.scrollLeft,e.clientY+viewport.scrollTop]
    viewport.setPointerCapture(e.pointerId)
  }
  viewport.onpointermove=e=>{
    if(pan && viewport.hasPointerCapture(e.pointerId))viewport.scrollTo(pan[0]-e.clientX,pan[1]-e.clientY)
  }
  viewport.onlostpointercapture=()=>{pan=null}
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
      p.el.style.width=px(pref.width || (id==='question'?320:390))
      p.body.hidden=!!pref.collapsed || board.classList.contains('titles')
      const count=p.body.querySelector('.tiptap')?.textContent.length || 0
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
        const current=Number(block.style.getPropertyValue('--equation-scale')) || 1
        const ratio=current*(block.clientWidth-3)/math.offsetWidth
        if(ratio<current-.002 || ratio>current+.01){
          const next=Math.max(.72,Math.min(1,ratio)).toFixed(3)
          if(Number(next)!==current)block.style.setProperty('--equation-scale',next)
        }
      }
      const m=measurePaper(p.el)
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
    highlight(active)
    if (fit || first) {
      zoom=Math.min(1,Math.max(.68,(viewport.clientWidth-12)/w))
      if (fit) zoom=Math.max(.15,Math.min(1,(viewport.clientWidth-84)/w,(viewport.clientHeight-76)/h))
      first=false
    }
    stage.style.transform='scale('+zoom+')'
    $('space').style.width=px(Math.ceil(w*zoom))
    $('space').style.height=px(Math.ceil(h*zoom))
    $('scale').textContent=Math.round(zoom*100)+'%'
    window.dispatchEvent(new Event('gitbrain:camera'))
    $('count').textContent=papers.size+' 个节点 · '+edges.length+' 条连线'
  }
  function focus(id) {
    if(board.classList.contains('titles')){titles(false);draw()}
    highlight(id)
    const g=geometry.get(id)
    if (!g) return
    viewport.scrollTo({left:g.x*zoom-viewport.clientWidth/2,top:(g.y-pad)*zoom})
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
    viewport.scrollTo({left:x*zoom-width/2,top:top*zoom-pad,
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
    el.innerHTML='<header class="grip"><i class="handle"></i><button class="parent" data-icon="undo" title="定位父节点"></button><strong></strong><small></small><button class="reset" title="自动排布" data-icon="board"></button><button class="center-node" title="居中阅读" data-icon="focus"></button><button class="fold collapse" data-icon="down"><span></span></button></header><div class="body"><div class="prose"></div><textarea hidden class="source" aria-label="Markdown 源码"></textarea></div><div class="resizer"></div>'
    const head=el.querySelector('header'), body=el.querySelector('.body')
    const reset=head.querySelector('.reset'),fold=head.querySelector('.fold')
    head.querySelector('strong').textContent=title
    icons(el)
    head.querySelector('.parent').hidden=!parent
    head.querySelector('.parent').onclick=()=>focus(parent)
    head.querySelector('.center-node').onclick=()=>{if(zoom<1)$('scale').click();focus(id)}
    el.onpointerover=e=>highlight(e.target.closest('[data-branch]')?.dataset.branch || id)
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
    reset.onclick=()=>saveLayout(id,{position:null})
    fold.onclick=()=>saveLayout(id,{collapsed:!layout[id]?.collapsed})
    el.onclick=e=>{
      const mark=e.target.closest('[data-branch]')
      if (mark && window.getSelection()?.isCollapsed) focus(mark.dataset.branch)
    }
    for (const grip of [head,el.querySelector('.resizer')]) {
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
  }
  $('fit').onclick=()=>{draw(true);viewport.scrollTo(0,0)}
  for (const [id,factor] of [['in',1.2],['out',1/1.2],['scale',0]]) {
    $(id).onclick=()=>{
      const old=zoom
      zoom=factor?Math.min(2,Math.max(.15,zoom*factor)):1
      draw()
      viewport.scrollTo(viewport.scrollLeft*zoom/old,viewport.scrollTop*zoom/old)
    }
  }
  function remove(id) {
    const p=papers.get(id)
    resize.unobserve(p.el)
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
      viewport.scrollTo(0,0)
    },
    render(prefs){
      layout={...prefs}
      draw()
      if(!$('drawer').hidden)list()
    }
  }
}
