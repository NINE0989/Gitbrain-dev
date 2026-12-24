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
      p.body.hidden=!!pref.collapsed
      p.fold.textContent=pref.collapsed?'展开':'收起'
      p.fold.setAttribute('aria-expanded',String(!pref.collapsed))
      p.reset.hidden=!pref.position
      const m=measurePaper(p.el)
      m.entry=p.head.offsetHeight/2
      if (p.body.hidden || p.body.firstElementChild.hidden) m.marks={}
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
    if (fit || first) {
      zoom=Math.min(1,Math.max(.68,(viewport.clientWidth-12)/w))
      if (fit) zoom=Math.max(.15,Math.min(1,(viewport.clientWidth-12)/w,(viewport.clientHeight-12)/h))
      first=false
    }
    stage.style.transform='scale('+zoom+')'
    $('space').style.width=px(Math.ceil(w*zoom))
    $('space').style.height=px(Math.ceil(h*zoom))
    $('scale').textContent=Math.round(zoom*100)+'%'
    $('count').textContent=papers.size+' 个节点 · '+edges.length+' 条连线'
  }
  function focus(id) {
    const g=geometry.get(id)
    if (!g) return
    viewport.scrollTo({left:(g.x-g.width/2-pad)*zoom,top:(g.y-pad)*zoom})
  }
  function add(id,parent,title) {
    const el=document.createElement('section')
    el.className='paper'
    el.dataset.id=id
    el.innerHTML='<header><strong></strong><button class="reset">自动排布</button><button class="fold"></button></header><div class="body"><div class="prose"></div><textarea hidden class="source" aria-label="Markdown 源码"></textarea></div><div class="resizer"></div>'
    const head=el.querySelector('header'), body=el.querySelector('.body')
    const reset=head.querySelector('.reset'),fold=head.querySelector('.fold')
    head.querySelector('strong').textContent=title
    head.title=title
    head.querySelector('strong').style.cssText='flex:1;min-width:0'
    body.firstElementChild.id=id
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
  return {add,remove,focus,schedule,render(prefs){layout={...prefs};draw()}}
}
