import {Decisions} from './decisions.jsx'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal,flushSync} from 'react-dom'
import {Icon} from '../../web/src/icons.tsx'
import {DiffEditor} from '../../web/src/features/convergence/DiffEditor.tsx'
import {planFor} from '../../../packages/runtime/src/convergence.ts'

const $=id=>document.getElementById(id)
const paper=id=>$(id).closest('.paper')
const labels={selection:'收束',merge:'归并',absorb:'吸纳'}
const where=b=>b.card || b.node

function Review({draft,branch,title,content,decide,focus,minimized,setMinimized,record}){
  const [name,rename]=useState(('整理 · '+title(where(branch))).slice(0,120))
  const refs=branch.createNode?[where(branch),...branch.sources]:branch.sources
  const [result,change]=useState(null)
  const [formatted,format]=useState(false)
  const [step,setStep]=useState(1)
  const region=useRef(null)
  const initial=useRef(null)
  const [restored,restore]=useState(null)
  useEffect(()=>{
    function recover(e){
      if(e.detail.request!==branch.request)return
      if(e.detail.title)rename(e.detail.title)
      restore(e.detail)
      format(false)
      setMinimized(false)
    }
    window.addEventListener('gb-recover',recover)
    return ()=>window.removeEventListener('gb-recover',recover)
  },[branch.request])
  useEffect(()=>{
    if(!result)return
    const snapshot=JSON.stringify([name,result.value])
    if(initial.current!==null && initial.current!==snapshot)
      draft(where(branch),result.value,branch.request,name)
    initial.current=snapshot
  },[result,name,branch.request])
  const steps=result?.steps || 0
  const blocked=!result?.value.trim() || result.unchanged || result.value.length>32000
  function jump(delta){
    const next=(Math.min(steps,step)-1+delta+steps)%steps+1
    setStep(next)
    region.current.querySelector('[data-step="'+next+'"]')?.scrollIntoView({block:'center'})
  }
  useEffect(()=>{
    if(!minimized){
      const frame=requestAnimationFrame(()=>{
        focus(where(branch))
        region.current?.querySelector('.review-tools')?.scrollIntoView({block:'nearest'})
      })
      return ()=>cancelAnimationFrame(frame)
    }
  },[minimized,branch.request])
  return <section ref={region} hidden={minimized} className="review" role="region" aria-label="收束预览">
    <div className="review-tools">
      <div className="review-caption">
        <div className="review-target"><Icon name="converge"/>{branch.prompt.split(' · ')[0]}</div>
        <button onClick={()=>format(!formatted)}><Icon name={formatted?'compare':'page'}/>{formatted?'返回差异':'预览排版'}</button>
        <button aria-label="暂时收起预览" onClick={()=>setMinimized(true)}><Icon name="down"/></button>
        <div className="line">
          <button onClick={()=>record(result?.value||'')}>记为决策</button>
          <button className="reject"  onClick={()=>decide(false)}>拒绝</button>
          <button className="primary" disabled={blocked} onClick={()=>!blocked&&decide(true,result.value,branch.createNode?(name.trim()||"画布整理"):undefined)}><Icon name="check" size={16}/>{branch.createNode?'接受并新建':'接受'}</button>
        </div>
      </div>
      {branch.createNode&&<input className="node-title" aria-label="新节点标题" maxLength={120} value={name} onChange={e=>rename(e.target.value)}/>}
      {branch.manual&&<small>手写模式 · 直接编辑下方正文。未确认的编辑仅在本页保留。</small>}
      <div className="review-key">
        {!formatted && steps>0 && <small className="diff-help">点 <b className="added">＋</b><b className="removed">−</b> 切换改动</small>}
        {!formatted && steps>0 && <div className="change-nav">
          <button aria-label="上一处改动" onClick={()=>jump(-1)}><Icon name="down" size={16}/></button>
          <small>{Math.min(step,steps)} / {steps}</small>
          <button aria-label="下一处改动" onClick={()=>jump(1)}><Icon name="down" size={16}/></button>
        </div>}
        {!!result?.off && <small>已停用 {result.off} 项</small>}
        {result?.unchanged && <small>正文无改动</small>}
        {result?.value.length>32000 && <small role="alert">请缩短到 32000 字以内</small>}
      </div>
      {!!refs.length&&<details className="review-sources"><summary>接受后保留 {refs.length} 个来源节点</summary>
        {refs.map(id=><div key={id}><strong>{title(id)}</strong><pre>{content(id)}</pre></div>)}</details>}
    </div>
    <DiffEditor key={restored?.id||branch.request} data={{original:branch.createNode?"":branch.quote,result:restored?.body??branch.replacement,plan:{}}} formatted={formatted} change={change}/>
  </section>
}

function AbsorbDialog({target,sources,title,instruction,write,submit,reset,record,replace}){
  const dialog=useRef(null)
  const [sending,setSending]=useState(false)
  const [error,setError]=useState('')
  useLayoutEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  async function confirm(manual){
    if(sending)return
    setSending(true)
    setError('')
    try {
      await submit(false,manual)
      // Successful creation remounts Synthesis for the new request.
      if(dialog.current)setError($('status').textContent || '未能开始吸纳，请重试')
    } finally { setSending(false) }
  }
  return <dialog className="absorb-dialog" ref={dialog} aria-labelledby="absorb-title"
    onCancel={e=>{e.preventDefault();if(!sending)reset()}}>
    <div className="absorb-top"><strong id="absorb-title">确认吸纳</strong>
      <button aria-label="关闭吸纳窗口" disabled={sending} onClick={reset}><Icon name="close"/></button></div>
    <div className="absorb-target"><b>目标</b>{title(target)}</div>
    <strong className="absorb-count">全部下级节点 · {sources.length} 个来源</strong>
    <ol>{sources.map((id,i)=><li key={id}><b>{i+1}</b>{title(id)}</li>)}</ol>
    <input aria-label="收束要求" placeholder="补充要求（可选）" maxLength={500} value={instruction} disabled={sending} onChange={e=>write(e.target.value)}/>
    <p>AI 将读取原题、目标和来源。结果先在目标节点预览，接受后才更新正文，来源节点保留。</p>
    {replace&&<p className="absorb-warning">发送后，当前未处理的建议将过期。</p>}
    {error&&<p role="alert">{error}</p>}
    <footer>
      <button disabled={sending} onClick={record}>决策记录</button>
      <button disabled={sending} onClick={()=>confirm(true)}>手写</button>
      <button disabled={sending} className="absorb-cancel" onClick={reset}>取消</button>
      <button disabled={sending} className="primary" onClick={()=>confirm(false)}>{sending?'提交中…':'确认吸纳'}</button>
    </footer>
  </dialog>
}

function Synthesis({draft,board,ids,title,content,start,decide,focus,clear,expired,saveDecision}){
  const [record,setRecord]=useState(null)
  const [pick,select]=useState(null)
  const [instruction,write]=useState('')
  const [mini,minimize]=useState(false)
  const b=board.branches.at(-1)
  const task=b?.sources && ['waiting','review'].includes(b.status)?b:null
  const review=task?.status==='review'
  const target=task?where(task):pick?.target
  const sources=task?.sources || pick?.sources || []
  const links=ids.map(id=>({id,parent:id==='answer'?'question':board.cards?.[id]?.parent}))
  const choosing=pick?.kind==='selection'
  const reset=()=>{select(null);write('')}
  function choose(kind,id){
    clear()
    const {ids:[dest,...rest]}=planFor(links,kind==='selection'?{kind,ids:[id]}:{kind,id})
    select({kind,target:dest,sources:rest})
    write('')
  }
  function toggle(id){
    if(!choosing || id===target)return
    select({...pick,sources:sources.includes(id)?sources.filter(key=>key!==id):[...sources,id]})
  }
  function submit(createNode=false,manual=false){
    if(!sources.length&&!manual)return
    if(createNode||manual){
      const label=manual?(createNode?'手写新节点':'手写'):'合成新节点'
      const prompt=label+' · '+title(target)+(instruction.trim()&&!manual?'。'+instruction.trim():'')
      return start(target,sources,prompt,{createNode,manual})
    }
    const prompt=labels[pick.kind]+' · 将 '+sources.length+' 个来源整理到「'+title(target)+'」'+(instruction.trim()?'。'+instruction.trim():'')
    return start(target,sources,prompt)
  }
  useLayoutEffect(()=>{
    for(const id of ids){
      const el=paper(id)
      delete el.dataset.absorb
      if(pick?.kind==='absorb'){
        if(id===target)el.dataset.absorb='目标'
        else if(sources.includes(id))el.dataset.absorb='来源 '+(sources.indexOf(id)+1)
      }
      delete el.dataset.picked
      delete el.dataset.synth
      const included=id===target || sources.includes(id)
      if(task && included)el.dataset.synth=review?'review':'pending'
      if(pick)el.dataset.picked=String(included)
      el.querySelector('.fold').disabled=!!review && !mini && id===target
    }
    $('workspace').classList.toggle('picking',!!pick)
  })
  useEffect(()=>{
    if(!pick||record||pick.kind==='absorb')return
    function key(e){if(e.key==='Escape'&&!e.isComposing)reset()}
    function click(e){
      const el=e.target.closest('.paper')
      if(!el || e.target.closest('button,.resizer'))return
      e.preventDefault()
      e.stopPropagation()
      if(e.type==='pointerdown' && !e.button)toggle(el.dataset.id)
    }
    document.addEventListener('keydown',key)
    const area=$('viewport')
    area.addEventListener('pointerdown',click,true)
    return ()=>{document.removeEventListener('keydown',key);area.removeEventListener('pointerdown',click,true)}
  },[pick,record])
  return <>
    {record&&<Decisions log={board.decisions||[]} nodes={record.nodes} initial={record.value} title={title} save={saveDecision} close={()=>setRecord(null)}/>}
    {createPortal(<button className="open-log" onClick={()=>setRecord({nodes:['answer'],value:''})}>决策记录 · {board.decisions?.length||0}</button>,$('log-slot'))}
    {links.map(({id,parent})=>{
      const picked=id===target || sources.includes(id)
      return createPortal(<>
        {pick?.kind==='absorb' && picked && <span className="absorb-label">{id===target?'目标':'来源 '+(sources.indexOf(id)+1)}</span>}
        {pick && pick.kind!=='absorb' && <button className="pick-node" aria-label={id===target?'目标节点':'选择节点'} aria-pressed={picked}
          disabled={!choosing || id===target} onClick={()=>toggle(id)}>{picked&&<Icon name="check" size={15}/>}</button>}
        {!pick && !task && <>
          {links.some(link=>link.parent===id)&&<button className="synth-action" title="将全部下级节点整合到本节点，保留下级节点" onClick={()=>choose('absorb',id)}>吸纳</button>}
          {parent&&<button className="synth-action" title="将本节点整合到上一级，保留本节点" onClick={()=>choose('merge',id)}>归并</button>}
        </>}
        {task && picked && <span className="synth-label">{review?'待审阅':'整理中'}</span>}
      </>,paper(id).querySelector('.synth-slot'),id)
    })}
    {!pick&&!task&&ids.map(id=>createPortal(<><button className="pick-start" onClick={()=>choose('selection',id)}><Icon name="converge" size={15}/>收束</button>
      <button className="write-start" onClick={()=>start(id,[],'手写 · '+title(id),{manual:true})}><Icon name="edit" size={15}/>手写</button></>,paper(id).querySelector('.pick-slot'),id+'pick'))}
    {pick?.kind==='absorb'&&<AbsorbDialog {...{target,sources,title,instruction,write,submit,reset}}
      replace={['waiting','review'].includes(b?.status)} record={()=>setRecord({nodes:[target,...sources],value:''})}/>}
    {pick&&pick.kind!=='absorb'&&<div className="synth-bar pick-bar" aria-label="选择收束节点">
      <div className="pick-info"><strong>已选 {sources.length+1} 个节点</strong>
        <small>目标 · {title(target)}</small></div>
      <div className="pick-sources">{sources.length?sources.map(id=><button key={id} title={title(id)} onClick={()=>choosing?toggle(id):focus(id)}>{title(id)}{choosing?' ×':''}</button>):'点击画布中的来源节点'}</div>
      <input aria-label="收束要求" placeholder="补充要求（可选）" maxLength={500} value={instruction} onChange={e=>write(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!e.repeat&&e.keyCode!==229)submit()}}/>
      <button onClick={()=>setRecord({nodes:[target,...sources],value:''})}>决策记录</button>
      <button onClick={()=>submit(choosing&&sources.length>0,true)}>手写</button>
      {choosing&&sources.length>0&&<button className="make-node" onClick={()=>submit(true)}>合成新节点</button>}
      <button className="primary" disabled={!sources.length} onClick={()=>submit()}><Icon name="converge"/>{labels[pick.kind]}</button>
      <button aria-label="取消多选" onClick={reset}><Icon name="close"/></button>
      <small className="pick-note">手写和决策仅在本地处理。AI 整理会发送原题、目标和来源。{['waiting','review'].includes(b?.status)&&'发送会使当前提案过期。'}</small>
    </div>}
    {task&&!review&&<div className="synth-bar progress-bar" role="status">
      {!expired&&<span className="pulse-bars"><b/><b/><b/><b/><b/></span>}
      {expired?'等待超时':('正在'+task.prompt.split(' · ')[0]+' · '+(sources.length+1)+' 个节点')}
      {expired&&<button onClick={()=>$('refresh').click()}>刷新</button>}
      <button title="停止接收本次提案，宿主仍可能继续生成" onClick={()=>decide(false)}>取消请求</button>
    </div>}
    {review&&createPortal(<Review draft={draft} content={content} record={value=>setRecord({nodes:[target,...sources],value})} branch={task} title={title} decide={decide} focus={focus} minimized={mini} setMinimized={minimize}/>,paper(target).querySelector('.proposal'))}
    {review&&mini&&<div className="synth-bar progress-bar" role="status"><Icon name="compare"/>收束完成<button className="primary" onClick={()=>minimize(false)}>查看预览</button></div>}
  </>
}

export function synthesis(api){
  const host=document.createElement('div')
  $('viewport').after(host)
  const root=createRoot(host)
  return (board,ids,expired=false)=>{
    const b=board.branches.at(-1)
    const key=[board.workspace,board.revision,b?.request,b?.status,ids.join(',')].join(':')
    flushSync(()=>root.render(<Synthesis key={key} {...api} board={board} ids={[...ids]} expired={expired}/>))
  }
}
