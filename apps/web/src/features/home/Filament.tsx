import {paint} from './sculpture.ts'
import {useLayoutEffect, useRef} from 'react'

export function motionPaused(){
  try{return localStorage.getItem('gitbrain:motion')==='paused'}catch{return false}
}
export function saveMotion(value:boolean){
  try{localStorage.setItem('gitbrain:motion',value?'paused':'play')}catch{}
}
// The loading veil starts at the same phase as the home canvas.
const phase={time:0,x:0,y:0}

// Orthographic projection of a moving trefoil. The strands are offset along
// the curve's local section, with a slowly precessing camera. All dimensions
// below are in units of the height of the instrument, independent of DPR.
export function Filament({quiet=false,paused=motionPaused()}:{quiet?:boolean;paused?:boolean}){
  const ref=useRef<HTMLCanvasElement>(null)
  const raster=useRef('')
  const writing=useRef(quiet)
  writing.current=quiet
  useLayoutEffect(()=>{
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')
    if(!ctx) return
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    let running=false,frame=0,last=0,mx=0,my=0,calm=0
    let {time,x,y}=phase
    let width=0,height=0,scale=1
    const point=(e:PointerEvent)=>{
      const box=canvas.getBoundingClientRect()
      mx=Math.max(-1,Math.min(1,(e.clientX-box.x)/box.width*2-1))
      my=Math.max(-1,Math.min(1,(e.clientY-box.y)/box.height*2-1))
    }
    function draw(now:number){
      if(!ctx)return
      if(running) frame=requestAnimationFrame(draw)
      if(running && now-last<(writing.current?62:32))return
      const dt=last?Math.min(.08,(now-last)/1000):0
      last=now
      calm+=((writing.current?1:0)-calm)*dt*3
      time+=dt*(1-calm*.77)
      x+=(mx-x)*dt*2.5
      y+=(my-y)*dt*2.5
      Object.assign(phase,{time,x,y})
      paint(ctx,width,height,scale,time,x,y)
    }
    function resize(){
      width=canvas.clientWidth
      height=canvas.clientHeight
      scale=Math.min(devicePixelRatio||1,2,1800/Math.max(1,width))
      // Neither pause nor the observer’s initial notification changes the pixel grid.
      // Clearing on either can rerasterize a still frame on a different GPU surface.
      const grid=[width,height,scale].join('/')
      if(raster.current===grid)return
      raster.current=grid
      canvas.width=Math.round(width*scale)
      canvas.height=Math.round(height*scale)
      paint(ctx!,width,height,scale,time,x,y)
    }
    function start(){
      cancelAnimationFrame(frame)
      last=0
      running=!(paused||motion.matches||document.hidden)
      if(running)frame=requestAnimationFrame(draw)
    }
    const observer=new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    window.addEventListener('pointermove',point,{passive:true})
    document.addEventListener('visibilitychange',start)
    motion.addEventListener('change',start)
    start()
    return ()=>{
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('pointermove',point)
      motion.removeEventListener('change',start)
      document.removeEventListener('visibilitychange',start)
    }
  },[paused])
  return <canvas className="wave" ref={ref} aria-hidden="true"/>
}
