import {useState} from 'react'
import {createPortal} from 'react-dom'
import type {SnapshotNode,SourceRef} from '@gitbrain/runtime'
import {Overlay} from '../document/Panels.tsx'
import {Answer} from '../document/Answer.tsx'
import {QuotePreview} from '../document/QuotePreview.tsx'
import {Icon} from '../../icons.tsx'

export type Comparison={
  nodes:SnapshotNode[]
  excerpts:SourceRef[]
  judgment:string
  destination?:string
}
export type CompareAction='decision'|'draft'|'generate'

type Props={
  destinations:{id:string;title:string}[]
  value:Comparison
  change:(value:Comparison)=>void
  close:()=>void
  proceed:(action:CompareAction)=>void
}

export function Compare({destinations,value,change,close,proceed}:Props) {
  const {nodes,excerpts,judgment}=value
  const [selection,select]=useState<{id:string;text:string}>()
  function take(node:SnapshotNode,text:string) {
    if (!text.trim() || excerpts.some(ref=>ref.node===node.id && ref.text===text)) return
    const ref={node:node.id,label:node.title||'未命名文稿',text,revision:node.revision}
    change({...value,excerpts:[...excerpts,ref]})
    select(undefined)
    window.getSelection()?.removeAllRanges()
  }
  return createPortal(<Overlay name="并排比较" close={close}>
    <div className="compare-columns">
      {nodes.map(node=>{
        const quote=selection?.id===node.id?selection.text:''
        const text=quote || node.markdown
        const taken=excerpts.some(ref=>ref.node===node.id && ref.text===text)
        return <section key={node.id} className="compare-column">
          <div className="line">
            <h3><QuotePreview text={node.title || '未命名文稿'}/></h3>
            <button disabled={taken || !text.trim()} onMouseDown={e=>e.preventDefault()}
              onClick={()=>take(node,text)} title="划选正文可以只摘取其中几句">
              <Icon name={taken?'check':'plus'} size={15}/>{taken?'已摘取':quote?'摘取选文':'摘取全文'}
            </button>
          </div>
          <div className="compare-reading" onPointerDown={()=>select(undefined)}>
            {node.markdown.trim()?<Answer value={node.markdown}
              quote={text=>select(text?{id:node.id,text}:undefined)}/>:<small>正文为空</small>}
          </div>
        </section>
      })}
    </div>
    <div className="compare-compose">
      <div className="compare-materials">
        {excerpts.length?<>
          <small>仅使用摘录</small>
          {excerpts.map((ref,index)=><button key={index} title={ref.label+' · '+ref.text}
            aria-label={'移除摘录 '+(index+1)} onClick={()=>change({...value,excerpts:excerpts.filter(item=>item!==ref)})}>
            <span>{ref.text}</span><Icon name="close" size={13}/>
          </button>)}
        </>:<small>当前使用所选节点全文。划选文字后可只摘取需要的部分。</small>}
      </div>
      <textarea aria-label="我的判断" placeholder="写下我的判断…" rows={2} value={judgment}
        onChange={e=>change({...value,judgment:e.target.value})}/>
      <div className="line">
        <button onClick={()=>proceed('decision')}><Icon name="check"/>记为决策</button>
        <button title="调用已配置的模型整理材料" onClick={()=>proceed('generate')}><Icon name="spark"/>AI 收束</button>
        <select aria-label="写入位置" value={value.destination??''}
          onChange={e=>change({...value,destination:e.target.value||undefined})}>
          <option value="">新建节点</option>
          {destinations.map(d=><option key={d.id} value={d.id}>追加到「{d.title}」</option>)}
        </select>
        <button className="primary" onClick={()=>proceed('draft')}><Icon name="pen"/>预览写入</button>
      </div>
    </div>
  </Overlay>,document.body)
}
