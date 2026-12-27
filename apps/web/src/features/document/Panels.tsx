import { useEffect, useRef, useState, type ReactNode } from 'react'
import type {Trace} from './provenance.ts'
import { Icon } from '../../icons.tsx'
import type { Version } from '../../store.ts'
import { cleanTitle, contentOf, type Clip } from './workspace.ts'
import type { Branch } from './branches.ts'
import { QuotePreview } from './QuotePreview.tsx'
import { Answer } from './Answer.tsx'

export function Overlay({ name, heading, close, children }: { name: string; heading?:ReactNode; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={name} onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === ref.current) close() }}>
    <div className="window"><div className="line">{heading??<h2>{name}</h2>}
      <button onClick={close} aria-label="关闭"><Icon name="close"/></button></div>{children}</div>
  </dialog>
}

export function ArchivedAnswers({rows,legacy,remove}:{
  rows:Branch[]; legacy:Clip[]; remove:(id:string)=>void
}) {
  const [confirm,setConfirm]=useState<string>()
  const [expanded,setExpanded]=useState<Set<string>>(()=>new Set())
  const archived=rows.filter(row=>row.merged || row.detached)
  if(!archived.length && !legacy.length)return null
  return <div className="branch-list" role="region" aria-label="历史问答">
    <h3>历史问答</h3>
    {archived.map(row=><details key={row.id} onToggle={e=>{
      const open=e.currentTarget.open
      setExpanded(previous=>{
        const next=new Set(previous)
        if(open) next.add(row.id)
        else next.delete(row.id)
        return next
      })
    }}>
      <summary><span><QuotePreview text={row.text}/></span><small>{row.status==='pending'?'正在生成':row.status==='failed'?'生成失败':row.merged?'已合并':row.detached?'原文已变':'未合并'} · {row.turns.length} 轮</small></summary>
      <div className="line">
        {confirm===row.id ? <>
          <small>删除该分支的全部记录？</small>
          <button onClick={()=>setConfirm(undefined)}>取消</button>
          <button className="danger" onClick={()=>remove(row.id)}>确认删除</button>
        </> : <>
          <small>{row.merged?'已并入草稿，保留问答记录':'未找到原选区，仍可查看答复'}</small>
          <button className="danger" onClick={()=>setConfirm(row.id)}>删除分支</button>
        </>}
      </div>
      {expanded.has(row.id) && row.turns.map((turn,i)=><div className="branch-turn" key={i}>
        {turn.quote && <blockquote><QuotePreview text={turn.quote}/></blockquote>}
        <div className="branch-question"><QuotePreview text={turn.question}/></div>
        <Answer value={turn.answer}/>
      </div>)}
    </details>)}
    {legacy.length>0 && <details className="previous-clips">
      <summary>旧版素材 <small>{legacy.length} 条</small></summary>
      {legacy.map(c=><div key={c.id}><b>{c.label}</b><p>{c.text}</p></div>)}
    </details>}
  </div>
}

export function History({ versions, restore, changed }: {
  versions: Version[]; restore: (v: Version) => void; changed: boolean
}) {
  return <div className="timeline">{versions.map((v, index) =>
    <details key={v.number} open={!index}>
      <summary>v{v.number}　{v.restoredFrom ? '恢复自 v' + v.restoredFrom : !index ? '当前版本' :
        v.number === 1 ? '初始文稿' : cleanTitle(contentOf(v).title)}
        {v.timestamp && <small>{new Date(v.timestamp).toLocaleString('zh-CN')}</small>}</summary>
      <pre>{v.content && '# ' + cleanTitle(v.content.title) + '\n\n'}{v.text}</pre>
      {v.content?.body.content?.map((block,index)=>{
        const trace:Trace|undefined=block.attrs?.trace
        const materials=trace && v.content?.materials?.[trace.key]
        if (!trace || !materials) return null
        return <details key={index}>
          <summary>第 {index+1} 块 · {trace.original.slice(0,32)}</summary>
          {materials.map((ref,i)=><blockquote key={i}>{trace.chosen.includes(i)?'来源':'参考材料'} · {ref.label} · v{ref.revision}<br/>{ref.text}</blockquote>)}
        </details>
      })}
      {v.change && <p>原文　{v.change.target.original}<br/>写入　{v.change.replacement}</p>}
      {!!v.evidence?.length && <small>本次编辑中使用过的材料（正文可能已手改或撤销）</small>}
      {(v.change?.sources ?? v.evidence ?? []).map((s, i) => <blockquote key={i}>{s.label} · {s.text}</blockquote>)}
      {(index > 0 || changed) && <button className="outline" onClick={() => restore(v)}>恢复为草稿</button>}
    </details>)}
    <p>恢复后先预览，保存版本后才会新增记录。</p>
  </div>
}
