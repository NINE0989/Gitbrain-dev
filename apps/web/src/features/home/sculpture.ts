const {sin,cos,PI}=Math
const tau=PI*2
const hash=(i:number)=>{const a=sin(i*123.34+2.31)*46234.51;return a-Math.floor(a)}
export function paint(c:CanvasRenderingContext2D,w:number,h:number,dpr:number,t:number,px:number,py:number){
  if(!w||!h)return
  c.setTransform(dpr,0,0,dpr,0,0)
  c.clearRect(0,0,w,h)
  const r=Math.min(h*.415,w*.345)
  const half=w*.5
  c.translate(half,h*.5)
  c.globalCompositeOperation='lighter'
  function aura(cx:number,cy:number,size:number,color:string,strength:number){
    const glow=c.createRadialGradient(cx,cy,0,cx,cy,size)
    glow.addColorStop(0,color)
    glow.addColorStop(1,'transparent')
    c.globalAlpha=strength
    c.fillStyle=glow
    c.fillRect(cx-size,cy-size,size*2,size*2)
  }
  aura(0,0,r*1.24,'#696969',.18)
  const sweep=c.createLinearGradient(-half,0,half,0)
  for(const [p,color] of [[0,'#9990'],[.2,'#999'],[.44,'#eee'],[.62,'#777'],[.78,'#aaa'],[1,'#9990']] as const)
    sweep.addColorStop(p,color)
  // The two paths divide into longer and shorter arcs, then meet the same node.
  c.strokeStyle=sweep
  for(let lane=0;lane<3;lane++){
    for(let k=0;k<31;k++){
      const f=k/30-.5
      c.beginPath()
      for(let i=0;i<=128;i++){
        const q=i/64-1
        const phase=q*7+lane*2.04+t*.42
        const amp=(.17+.16*cos(4*q))*(.95+f)+.1
        const wave=sin(phase+f*2)*amp+sin(phase*.53-f*2+t*.21)*.14+f*.24
        const bend=sin(q*3.1)*.4+px*.13
        c.lineTo(q*half,r*(wave+bend)*(.42+Math.abs(q))*.9)
      }
      c.lineWidth=k%10===0?.92:.57
      c.globalAlpha=(k%10===0?.24:.09)*(lane===0?1:.68)
      c.stroke()
    }
  }
  for(let i=0;i<640;i++){
    const u=(hash(i)+t*.009)%1
    const xx=(u-.5)*w
    const yy=(hash(i+1300)-.5)*h*(.12+hash(i+77)*.91)+sin(9*u+t*.35+i)*5
    const size=.45+hash(i+210)**5*1.5
    c.globalAlpha=(.4+.34*sin(i+t*.73))*sin(u*PI)
    c.fillStyle=i%7===0?'#fff':i%2?'#aaa':'#777'
    c.fillRect(xx,yy,size,size)
  }
  // A (2,3) torus knot with a pleated, expanding cross-section. Project
  // rotating rings before stroking, so folds change shape as well as opacity.
  const angle=.48+.46*sin(t*.27)+py*.28
  const spin=-.45+t*.155+px*.33
  const az=.38*sin(t*.31)+px*.25
  const sa=sin(angle),ca=cos(angle),sb=sin(az),cb=cos(az)
  const gradient=c.createLinearGradient(-r,-.45*r,r,.52*r)
  const light=.47+sin(t*.65)*.16
  for(const [offset,color] of [[0,'#666'],[.15,'#ddd'],[light-.12,'#777'],[light,'#fff'],[light+.15,'#777'],[.88,'#eee'],[1,'#aaa']] as const)
    gradient.addColorStop(offset,color)
  const count=240
  const samples=Array.from({length:count+1},(_,i)=>{
    const u=tau*i/count,v=u*2+spin
    const a=3*u+t*.29
    const radius=.645+.26*cos(a)
    const fold=sin(u*5-t*.55)
    return {co:cos(v),si:sin(v),radius,z:.43*sin(a),a:a+u*2+fold*.5,w:.14+.042*fold}
  })
  function coord(i:number,f:number){
    const p=samples[i]!,b=p.a+f*2.5
    const rad=p.radius+p.w*(.88*cos(b)+f*.82)
    const xx=p.co*rad,yy=p.si*rad,zz=p.z+p.w*(sin(b)*1.22+f)
    const y=ca*yy-sa*zz,z=sa*yy+ca*zz
    const d=r*.94*(1+.1*(cb*z-sb*xx))
    return [(cb*xx+sb*z)*d,y*d] as const
  }
  c.strokeStyle=gradient
  const n=w<600?70:102
  for(let k=0;k<=n;k++){
    const f=k/n*2-1
    c.beginPath()
    for(let i=0;i<=count;i++){
      const [x,y]=coord(i,f)
      c.lineTo(x,y)
    }
    c.closePath()
    const edge=k===n||k===0
    c.lineWidth=edge?1.3:k%12===0?.95:.62
    c.globalAlpha=edge?.78:k%12===0?.46:.115+.068*sin(k*.46)
    c.stroke()
  }
  c.fillStyle=gradient
  for(let i=0;i<1250;i++){
    const j=Math.floor((hash(i+832)+t*.022)%1*count)
    const [x,y]=coord(j,(hash(i+2000)-.5)*2.5)
    const size=hash(i+2)*1.3+.35
    c.globalAlpha=.52+.36*sin(t*1.75+i)
    c.fillRect(x,y,size,size)
  }
  for(let m=0;m<6;m++){
    const phase=((t*.027+m/6+.05)%1)*count
    const i=Math.floor(phase)
    const f=m%2?1:-1
    const [ax,ay]=coord(i,f),[bx,by]=coord(i+1,f)
    const x=ax+(bx-ax)*(phase-i),y=ay+(by-ay)*(phase-i)
    aura(x,y,15,'#eee',.42)
    c.fillStyle='#fff'
    c.globalAlpha=.94
    c.beginPath()
    c.arc(x,y,1.65,0,tau)
    c.fill()
  }
  c.globalCompositeOperation='source-over'
  c.globalAlpha=1
}
