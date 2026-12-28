import { useEffect, useState } from 'react'
import { Brand } from './Home.tsx'
import { Filament } from './Filament.tsx'

export type HandoffPhase = 'holding' | 'revealing'

/**
 * The quiet stand-in shown while the real Board is loading. It covers the gap
 * between submitting and the Board's first paint: same colours, same sculpture, the
 * actual title summary, and one short live status. It never takes pointer input
 * or focus, so the Board and its Stop button stay usable underneath.
 */
export function HomeHandoff({ title, phase, expires, reconnecting }: { title: string; phase: HandoffPhase; expires?:number; reconnecting?:boolean }) {
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    if(!expires)return
    const tick=setInterval(()=>setNow(Date.now()),1000)
    return ()=>clearInterval(tick)
  },[expires])
  const seconds=expires?Math.max(0,Math.ceil((expires-now)/1000)):0

  return <div className={'gb-handoff' + (phase === 'revealing' ? ' is-leaving' : '')} data-phase={phase}>
    <header className="gb-handoff-head" aria-hidden="true">
      <Brand/>
    </header>
    <div className="gb-handoff-body">
      <div className="gb-handoff-visual" aria-hidden="true">
        <Filament quiet />
        <p className="gb-handoff-title">{title}</p>
        <span className="gb-handoff-rule" />
      </div>
      <p className="gb-handoff-status" role="status" aria-live="polite" aria-atomic="true">
        {reconnecting?'暂时无法读取结果，正在重连…':!expires?'正在发送起稿请求…':
          seconds>0?'等待 Codex 回传，完成后自动打开画布':'正在核对最后一次结果…'}
      </p>
      {expires && <p className="gb-handoff-status" role="timer">剩余 {seconds} 秒</p>}
    </div>
  </div>
}
