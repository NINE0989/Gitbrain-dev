import { useEffect, useState } from 'react'
import { Icon } from '../../icons.tsx'
import { Wave } from './Home.tsx'

export type HandoffPhase = 'holding' | 'revealing'

/**
 * The quiet stand-in shown while the real Board is loading. It covers the gap
 * between submitting and the Board's first paint: same paper, same wave, the
 * actual title summary, and one short live status. It never takes pointer input
 * or focus, so the Board and its Stop button stay usable underneath.
 */
export function HomeHandoff({ title, phase }: { title: string; phase: HandoffPhase }) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (phase !== 'holding') return
    const timer = window.setTimeout(() => setSlow(true), 1500)
    return () => window.clearTimeout(timer)
  }, [phase])

  return <div className={'gb-handoff' + (phase === 'revealing' ? ' is-leaving' : '')} data-phase={phase}>
    <header className="gb-handoff-head" aria-hidden="true">
      <div className="brand"><span><Icon name="branch" size={21} /></span>GitBrain</div>
    </header>
    <div className="gb-handoff-body">
      <div className="gb-handoff-visual" aria-hidden="true">
        <Wave id="gb-handoff-ink" />
        <p className="gb-handoff-title">{title}</p>
        <span className="gb-handoff-rule" />
      </div>
      <p className="gb-handoff-status" role="status" aria-live="polite" aria-atomic="true">
        {phase === 'holding' && slow ? '仍在打开文稿…' : '已收到，正在起稿…'}
      </p>
    </div>
  </div>
}
