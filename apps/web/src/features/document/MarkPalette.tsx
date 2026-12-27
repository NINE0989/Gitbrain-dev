import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {Editor} from '@tiptap/react'
import type {BranchMark} from '@gitbrain/runtime'
import {Icon} from '../../icons.tsx'
import type {useBranches} from './branches.ts'
import './marks.css'

const tones=typeof document!=='undefined' && document.documentElement.hasAttribute('data-dsh')
  ? [['rose','灰阶一'],['yellow','灰阶二'],['mint','灰阶三'],['blue','灰阶四'],['violet','灰阶五']] as const
  : [['rose','珊瑚粉'],['yellow','浅黄'],['mint','薄荷绿'],['blue','天蓝'],['violet','淡紫']] as const
const styles=[['fill','背景高亮'],['underline','直线下划线'],['wave','波浪下划线']] as const
const fallback:BranchMark={tone:'yellow',style:'fill'}
type Target={id:string; x:number; top:number; bottom:number}

export function MarkPalette({editor,branches}:{editor:Editor;branches:ReturnType<typeof useBranches>}) {
  const [target,setTarget]=useState<Target>()
  const box=useRef<HTMLDivElement>(null)
  const timer=useRef<number>(0)
  function keep(){clearTimeout(timer.current)}
  function close(){keep();setTarget(undefined)}
  function leave(){keep();timer.current=window.setTimeout(close,220)}
  useEffect(()=>{
    const root=editor.view.dom
    function enter(e:PointerEvent){
      if(e.buttons || e.pointerType==='touch' || !(e.target instanceof Element)) return
      const math=e.target.closest('.math-view')
      const mark=math?.nextElementSibling ?? e.target.closest('.branch-mark')
      if(!(mark instanceof HTMLElement) || !mark.matches('.branch-mark:not(.branch-pending,.branch-failed)')) return
      const line=Array.from((math??mark).getClientRects()).find(r=>r.top<=e.clientY && r.bottom>=e.clientY)
      if(!line) return
      keep()
      const x=e.clientX
      timer.current=window.setTimeout(()=>{
        if(mark.isConnected && !document.querySelector('dialog[open],.assist')) {
          setTarget({id:mark.dataset.branch!,x,top:line.top,bottom:line.bottom})
        }
      },260)
    }
    root.addEventListener('pointerover',enter)
    root.addEventListener('pointerout',leave)
    root.addEventListener('pointerdown',close)
    root.addEventListener('keydown',close)
    return ()=>{
      keep()
      root.removeEventListener('pointerover',enter)
      root.removeEventListener('pointerout',leave)
      root.removeEventListener('pointerdown',close)
      root.removeEventListener('keydown',close)
    }
  },[editor])
  const row=target && branches.rows.find(b=>b.id===target.id && !b.status && !b.detached && !b.merged)
  useLayoutEffect(()=>{
    const el=box.current
    if(!target || !el) return
    const edge=document.querySelector('.board')?.getBoundingClientRect().left??0
    const left=Math.min(innerWidth-el.offsetWidth-8,Math.max(edge+8,target.x-el.offsetWidth/2))
    const above=target.top-el.offsetHeight-7
    el.style.left=left+'px'
    el.style.top=(above>68?above:target.bottom+7)+'px'
    function outside(e:Event){if(!el!.contains(e.target as Node)) close()}
    function key(e:KeyboardEvent){if(e.key==='Escape') close()}
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('keydown',key)
    window.addEventListener('gitbrain:camera',close)
    window.addEventListener('scroll',close,true)
    window.addEventListener('resize',close)
    return ()=>{
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('keydown',key)
      window.removeEventListener('gitbrain:camera',close)
      window.removeEventListener('scroll',close,true)
      window.removeEventListener('resize',close)
    }
  },[target,!!row])
  if(!row) return null
  const mark=row.mark??fallback
  return createPortal(<div className="mark-palette" ref={box} role="group" aria-label="划词标记样式"
    data-tone={mark.tone} onPointerEnter={keep} onPointerLeave={leave}
    onPointerDown={e=>{e.stopPropagation();e.preventDefault()}}>
    {styles.map(([style,label])=><button key={style} data-mark={style} aria-pressed={mark.style===style}
      title={label} aria-label={label} onClick={()=>branches.restyle(row.id,{...mark,style})}><span>A</span></button>)}
    <i/>
    {tones.map(([tone,label])=><button key={tone} data-tone={tone} title={label} aria-label={label}
      aria-pressed={mark.tone===tone} onClick={()=>branches.restyle(row.id,{...mark,tone})}>
      {mark.tone===tone && <Icon name="check" size={16}/>}
    </button>)}
  </div>,document.body)
}
