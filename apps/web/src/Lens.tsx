import {useContext,useEffect,useRef,useState} from 'react'
import type {SourceRef} from '@gitbrain/runtime'
import {Surfaces,type Surface} from './features/convergence/surfaces.ts'
import {Icon} from './icons.tsx'
import './lens.css'

export type LensInfo={id:string;pos:number;refs:SourceRef[];review:boolean;manage:()=>void}
type Hit={node:string;el:HTMLElement}
function match(s:Surface|undefined,r:SourceRef):Hit|undefined{
  if(!s||s.editor.isDestroyed||!r.text.trim())return
  const editor=s.editor
  if(r.branch){
    const el=editor.view.dom.querySelector<HTMLElement>('[data-branch="'+CSS.escape(r.branch)+'"]')
    return el?{node:r.node,el}:undefined
  }
  if(s.read().markdown===r.text)return {node:r.node,el:editor.view.dom}
  const hits:Hit[]=[]
  editor.state.doc.descendants((n,pos)=>{
    if(!n.isTextblock)return
    const text=n.textContent
    if(text.includes(r.text)){
      const el=editor.view.nodeDOM(pos) as HTMLElement
      if(el)hits.push({node:r.node,el})
      if(text.indexOf(r.text)!==text.lastIndexOf(r.text))hits.push({node:r.node,el})
    }
    return false
  })
  return hits.length===1?hits[0]:undefined
}

export function Lens({info,exit}:{info:LensInfo;exit:(edit?:boolean)=>void}){
  const registry=useContext(Surfaces)
  const svg=useRef<SVGSVGElement>(null)
  const [found,setFound]=useState(0)
  const [index,setIndex]=useState(-1)
  const last=useRef(exit);last.current=exit
  useEffect(()=>{
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopImmediatePropagation();last.current()}}
    window.addEventListener('keydown',esc,true)
    const root=svg.current!
    const board=root.closest<HTMLElement>('.board')!
    const src=registry.get(info.id)
    const target=src?.editor.view.nodeDOM(info.pos) as HTMLElement
    const anchors=info.refs.map(r=>match(registry.get(r.node),r))
    const nodes=[target,...anchors.map(hit=>hit?.el)].filter(Boolean) as HTMLElement[]
    const papers=new Set(nodes.map(el=>el.closest<HTMLElement>('.paper')).filter(Boolean))
    const muted=Array.from(board.querySelectorAll<HTMLElement>('.paper')).filter(el=>!papers.has(el))
    muted.forEach(el=>el.classList.add('lens-mute'))
    board.classList.add('lens-active')
    let prev='',raf=0
    function draw(){
      const a=target?.getBoundingClientRect()
      const bounds=root.getBoundingClientRect()
      if(!a||!a.height||!a.width)return
      const group=anchors.map((hit,i)=>({b:hit?.el.getBoundingClientRect(),i}))
        .filter(({b})=>b&&b.height>0&&b.width>0)
      const snapshot=JSON.stringify([a,bounds,group])
      if(snapshot===prev)return
      prev=snapshot
      setFound(group.length)
      root.replaceChildren()
      const shape=(tag:string,attrs:Record<string,string|number>)=>{
        const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
        for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v))
        root.append(el);return el
      }
      const shade=(r:DOMRect,color:string,alpha:number,primary=false)=>{
        const x=r.left-bounds.left-5,y=r.top-bounds.top-2
        const h=r.height-(primary?35*(target.closest<HTMLElement>('.paper')!.getBoundingClientRect().width/target.closest<HTMLElement>('.paper')!.offsetWidth):0)
        shape('rect',{x,y,width:r.width+10,height:Math.max(h+4,16),rx:6,fill:color,opacity:alpha})
      }
      shade(a,'#facb34',.28,true)
      for(const {b,i} of group){
        if(!b)continue
        const visible=index===-1||index===i
        const color=i%2?'#067975':'#305cce'
        shade(b,color,visible?.14:.035)
        const vertical=b.left<a.right&&b.right>a.left
        const right=a.right<bounds.right-85
        const dir=vertical?(right?1:-1):a.left<b.left?1:-1
        const ax=(dir===1?a.right:a.left)-bounds.left+dir*6,ay=a.top-bounds.top+Math.min(20,a.height*.28)
        const bx=(vertical?(dir===1?b.right:b.left):dir===1?b.left:b.right)-bounds.left+(vertical?dir:-dir)*6
        const by=b.top-bounds.top+Math.min(20,b.height*.4)
        const mx=vertical?(dir===1?Math.max(ax,bx):Math.min(ax,bx))+dir*(48+18*i):(ax+bx)*.5
        const d='M '+ax+' '+ay+' C '+mx+' '+ay+' '+mx+' '+by+' '+bx+' '+by
        shape('path',{d,stroke:color,'stroke-width':2,'stroke-linecap':'round',fill:'none',opacity:visible?.85:.09})
        if(!visible)continue
        shape('circle',{cx:ax,cy:ay,r:3,fill:color})
        shape('circle',{cx:bx,cy:by,r:10,fill:color})
        shape('text',{x:bx,y:by+4,fill:'white','text-anchor':'middle','font-size':12,'font-weight':600}).textContent=String(i+1)
      }
    }
    const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
    const resize=new ResizeObserver(schedule)
    for(const el of [board,...nodes])resize.observe(el)
    board.addEventListener('gitbrain:layout',schedule)
    window.addEventListener('gitbrain:camera',schedule)
    window.addEventListener('resize',schedule)
    draw()
    return ()=>{
      resize.disconnect()
      board.removeEventListener('gitbrain:layout',schedule)
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown',esc,true)
      window.removeEventListener('gitbrain:camera',schedule)
      window.removeEventListener('resize',schedule)
      board.classList.remove('lens-active')
      muted.forEach(el=>el.classList.remove('lens-mute'))
    }
  },[info,index,registry])
  return <>
    <svg className="source-lens" ref={svg} aria-hidden="true"/>
    <div className="lens-tools" role="toolbar" aria-label="核对来源">
      <strong>{info.review?'段落待核对':'本段来源'}</strong>
      {info.refs.map((r,i)=><button key={i} aria-pressed={index===i} title={r.label} onClick={()=>setIndex(index===i?-1:i)}>
        <b>{i+1}</b><span>{r.label.replace(/^所选节点 · /,'')}</span>
      </button>)}
      {found<info.refs.length&&<small>有原文已更改或无法定位</small>}
      <button onClick={()=>exit(true)}>管理来源</button>
      <button className="back-lens" title="返回原段 (Esc)" onClick={()=>exit()}><Icon name="undo" size={16}/>返回原段</button>
    </div>
  </>
}
