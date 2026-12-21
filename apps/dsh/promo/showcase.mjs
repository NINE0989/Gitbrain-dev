import {paint} from '../../web/src/features/home/sculpture.ts'

const canvas=document.querySelector('canvas')
const ctx=canvas.getContext('2d')
const reduce=matchMedia('(prefers-reduced-motion:reduce)')
const toggle=document.querySelector('#toggle')
let t=0,last=0,frame=0,paused=reduce.matches,x=0,y=0,tx=0,ty=0
function draw(){
  paint(ctx,canvas.clientWidth,canvas.clientHeight,canvas.width/canvas.clientWidth,t,x,y)
}
function play(now){
  frame=requestAnimationFrame(play)
  if(now-last<40)return
  t+=last?Math.min(.1,(now-last)*.001):0
  x+=(tx-x)*.12;y+=(ty-y)*.12
  last=now;draw()
}
function sync(){
  cancelAnimationFrame(frame)
  toggle.textContent=paused?'播放动效':'暂停动效'
  last=0
  if(!paused && !document.hidden)frame=requestAnimationFrame(play)
}
new ResizeObserver(()=>{
  const scale=Math.min(2,devicePixelRatio,2200/canvas.clientWidth)
  canvas.width=Math.round(canvas.clientWidth*scale)
  canvas.height=Math.round(canvas.clientHeight*scale)
  draw()
}).observe(canvas)
document.addEventListener('pointermove',e=>{
  tx=e.clientX/innerWidth*2-1;ty=e.clientY/innerHeight*2-1
})
document.addEventListener('visibilitychange',sync)
toggle.onclick=()=>{paused=!paused;sync()}
reduce.onchange=()=>{paused=reduce.matches;sync()}
sync()
const screens=[...document.querySelectorAll('figure')]
const controls=[...document.querySelectorAll('nav button')]
controls.forEach((button,index)=>{
  button.onclick=()=>{
    controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
    screens.forEach((screen,i)=>screen.hidden=index!==i)
  }
})
const photo=document.querySelector('#photo')
for(const img of document.querySelectorAll('figure img')){
  const zoom=document.createElement('button')
  zoom.className='zoom'
  zoom.setAttribute('aria-label','放大查看'+img.alt)
  img.replaceWith(zoom)
  zoom.appendChild(img)
  zoom.onclick=()=>{
    photo.querySelector('img').src=img.src
    photo.querySelector('img').alt=img.alt
    photo.showModal()
    photo.scrollLeft=(photo.scrollWidth-photo.clientWidth)*.65
  }
}
photo.onclick=()=>photo.close()
const guide=document.querySelector('#guide')
document.querySelector('#try').onclick=()=>guide.showModal()
guide.onclick=e=>{if(e.target===guide)guide.close()}
document.querySelector('#close').onclick=()=>guide.close()
