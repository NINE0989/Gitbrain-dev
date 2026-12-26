import {createRoot} from 'react-dom/client'
import {useAnchor} from '../../web/src/features/document/Anchor.ts'
import {useState,useEffect} from 'react'

// Writer.tsx, isolated from the web model and attachment clients.
function WritingProgress({writing}) {
  const [seconds,setSeconds] = useState(0)
  useEffect(()=>{
    if (writing) return
    const start = Date.now()
    const timer = window.setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000)
    return ()=>window.clearInterval(timer)
  },[writing])
  return <div className="progress" aria-hidden="true">
    <div className="progress-label">
      <span className="pulse-bars"><b/><b/><b/><b/><b/></span>
      {writing ? '正在写入正文' : seconds<8 ? '正在等待回答' : '仍在等待模型响应'}
      {!writing && seconds>=3 && <small>{seconds} 秒</small>}
    </div>
    {!writing && <div className="skeleton"><span/><span/><span/></div>}
  </div>
}

const panel={current:document.getElementById('composer')}
const controller=createRoot(document.createElement('div'))

function Anchor({editor,scope}) {
  useAnchor(editor,scope,panel)
  return null
}

export function positionPrompt(anchor) {
  const box=panel.current
  box.hidden=!anchor
  controller.render(anchor?.editor ? <Anchor {...anchor}/> : null)
  if (!anchor || anchor.editor) return
  // Plain Markdown textarea has no ProseMirror coordinates.
  const place=()=>{
    const rect=anchor.source.getBoundingClientRect()
    const left=Math.max(10,Math.min(innerWidth-box.offsetWidth-10,rect.left))
    box.style.left=left+'px'
    box.style.top=Math.max(10,Math.min(innerHeight-box.offsetHeight-10,rect.bottom+8))+'px'
    box.dataset.side='below'
    box.style.setProperty('--pin','30px')
  }
  place()
}

export function progress(element) {
  const root=createRoot(element)
  root.render(<WritingProgress writing={false}/>)
  return ()=>root.unmount()
}
