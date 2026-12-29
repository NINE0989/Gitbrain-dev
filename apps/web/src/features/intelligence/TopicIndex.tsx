import {requestInWorkspace} from '../../adapters/dsh.ts'
import {useEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {completedAnswer,semanticTopics,topicMatches,topicVerdict,type TopicMatch,type TopicVerdict} from '@gitbrain/runtime'
import {Overlay} from '../document/Panels.tsx'
import {ReadingQuote} from '../document/QuotePreview.tsx'
import {topicEncoder} from './client.ts'
import {preferenceEvent} from './preferences.ts'
import {library,linkPrefix,pair,readLink,readTopic,type IndexedTopic,type Link} from './topics.ts'
import './topics.css'
import {GraphPanel} from './GraphPanel.tsx'
import {notify,pointPrefix} from './points.ts'

type Props={initial?:string;graph?:boolean;close:()=>void}
export function TopicIndex({initial,graph,close}:Props) {
  const [map,setMap]=useState(!!graph)
  const [rows,setRows]=useState<IndexedTopic[]>()
  const [id,select]=useState(initial)
  const [revision,refresh]=useState(0)
  const [failure,fail]=useState(false)
  useEffect(()=>{
    const task=new AbortController()
    function reload(){setRows(undefined);refresh(n=>n+1)}
    function changed(e:StorageEvent) {
      if (!e.key || ['gitbrain:recent:','gitbrain:canvas:','gitbrain:recovery:','gitbrain:semantic',linkPrefix,pointPrefix].some(prefix=>e.key!.startsWith(prefix))) reload()
    }
    window.addEventListener('storage',changed)
    window.addEventListener(preferenceEvent,reload)
    library(task.signal).then(items=>{
      if (!task.signal.aborted) {setRows(items);fail(false)}
    }).catch(()=>{if (!task.signal.aborted) fail(true)})
    return ()=>{
      task.abort()
      window.removeEventListener('storage',changed)
      window.removeEventListener(preferenceEvent,reload)
    }
  },[revision])
  const base=rows?.find(row=>row.id===id)??rows?.[0]
  return createPortal(<Overlay name={map?'知识图谱':'话题索引'} close={close} heading={
    <div className="graph-tabs">
      <button aria-pressed={map} onClick={()=>setMap(true)}>知识图谱</button>
      <button aria-pressed={!map} onClick={()=>setMap(false)}>话题索引</button>
    </div>
  }>
    {failure?<p role="alert">无法读取本机话题，请检查浏览器存储。</p>:!rows?<p role="status">正在读取本机话题…</p>:
      map?<GraphPanel entries={rows} initial={base?.id} close={close} browse={id=>{select(id);setMap(false)}}/>:
      !base?<p>打开或写下两个话题后，就可以在这里探索它们的联系。</p>:<>
        <div className="topic-source"><label htmlFor="topic-base">以此为起点</label>
          <select id="topic-base" value={base.id} onChange={e=>select(e.target.value)}>
            {rows.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
          </select>
          {initial!==base.id && <a href={'#'+base.id} onClick={close}>打开话题</a>}
        </div>
        {rows.length===1?<p>本机只有一个话题。新增话题后，这里会根据正文和分支自动寻找联系。</p>:
          <Matches key={base.id} base={base} entries={rows} close={close}/>}
      </>}
  </Overlay>,document.body)
}

function Matches({base,entries,close}:{base:IndexedTopic;entries:IndexedTopic[];close:()=>void}) {
  const [matches,show]=useState<TopicMatch[]>(()=>topicMatches(base,entries))
  const [status,report]=useState('正在匹配语义…')
  const [current,select]=useState('')
  const [filter,search]=useState('')
  const [revision,update]=useState(0)
  const topics=useMemo(()=>new Map(entries.map(t=>[t.id,t])),[entries])
  useEffect(()=>{
    const model=topicEncoder()
    if (!model) {report('仅本机规则');return}
    const task=new AbortController()
    semanticTopics(base,matches,model,task.signal).then(result=>{
      if (!task.signal.aborted) {show(result);report('本机规则与语义匹配完成')}
    }).catch(()=>{if (!task.signal.aborted) report('语义检索不可用，已使用本机规则')})
    return ()=>task.abort()
  },[base])
  const needle=filter.trim().toLowerCase()
  const ranked=useMemo(()=>matches.map(match=>{
    const other=topics.get(match.topic.id)!
    const link=readLink(base,other)
    // Keep the exact same evidence on the reverse side, even if re-ranking
    // would now prefer another passage. The link stores positions, not text.
    if (link?.positions) {
      const left=base.passages[link.positions[base.id]??-1]
      const right=other.passages[link.positions[other.id]??-1]
      if (left && right && (left!==match.excerpts[0] || right!==match.excerpts[1]))
        match={...match,excerpts:[left,right],reference:false,semantic:false,shared:[]}
    }
    return {match,other,link}
  }).sort((a,b)=>Number(b.link?.state==='linked')-Number(a.link?.state==='linked')),[topics,base,matches,revision])
  const rows=ranked.filter(({other,link,match})=>needle?other.title.toLowerCase().includes(needle):
    link?link.state==='linked':other.digest!==base.digest && match.score>0)
  const picked=rows.find(r=>r.other.id===current)??rows[0]
  useEffect(()=>{if (picked && !current) select(picked.other.id)},[picked,current])
  return <>
    <div className="topic-status"><span role="status">{status}</span><span>{entries.length} 个话题</span></div>
    <div className="topic-columns">
      <div className="topic-menu">
        <input aria-label="按标题查找话题" type="search" placeholder="查找其他话题" value={filter} onChange={e=>search(e.target.value)}/>
        <div>{rows.map(({other,link,match})=>
          <button key={other.id} aria-pressed={other===picked?.other} onClick={()=>select(other.id)}>
            <small>{link?.state==='linked'?'已关联':link?'已忽略':match.score?'建议关联':'手动关联'}</small>{other.title}
          </button>)}</div>
      </div>
      {!picked?<p>{needle?'没有找到这个标题。':'暂时没有更多关联。搜索标题可手动建立双链，也能找回已忽略的话题。'}</p>:
        <Evidence key={JSON.stringify([picked.other.id,picked.match.excerpts])} base={base} {...picked}
          changed={()=>{select(picked.other.id);update(n=>n+1)}} close={close}/>}
    </div>
  </>
}

function Evidence({base,other,link,match,changed,close}:{
  base:IndexedTopic;other:IndexedTopic;link?:Link;match:TopicMatch;changed:()=>void;close:()=>void
}) {
  const {key,version}=pair(base,other)
  const [answer,setAnswer]=useState<TopicVerdict>()
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const pending=useRef<AbortController|null>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  async function act(action:'check'|'linked'|'dismissed'|'remove') {
    const task=new AbortController()
    pending.current?.abort()
    pending.current=task
    const signal=task.signal
    async function verify() {
      const [a,b]=await Promise.all([readTopic(base.id,signal),readTopic(other.id,signal)])
      signal.throwIfAborted()
      if (!a || !b || pair(a,b).version!==version) throw Error('原文已变动，请重新打开话题索引。')
    }
    warn('')
    setBusy(action==='check')
    try {
      await verify()
      if (action==='check') {
        const response=await requestInWorkspace({action:'relate',webMode:'off',excerpts:match.excerpts},signal)
        const suggestion=topicVerdict(await completedAnswer(response))
        await verify()
        setAnswer(suggestion)
      } else {
        if (action==='remove') localStorage.removeItem(key)
        else {
          const verdict=action==='linked' && answer?.relation!=='无关'?answer:undefined
          const positions=action==='linked'?{[base.id]:base.passages.indexOf(match.excerpts[0]),
            [other.id]:other.passages.indexOf(match.excerpts[1])}:undefined
          localStorage.setItem(key,JSON.stringify({state:action,version,verdict,positions}))
        }
        setAnswer(undefined)
        notify()
        changed()
      }
    } catch (err) {
      if (!signal.aborted) warn(err instanceof Error?err.message:'未能完成操作，请稍后重试。')
    } finally {if (!signal.aborted) setBusy(false)}
  }
  const linked=link?.state==='linked'
  const outdated=linked && link.version!==version
  const verdict=answer??(outdated?undefined:link?.verdict)
  const why=[match.reference?'文中双链引用':'',match.shared.length?'共同词 · '+match.shared.join('、'):'',match.semantic?'语义相近':''].filter(Boolean)
  return <section className="topic-evidence">
    <div className="topic-target"><strong>{other.title}</strong><a href={'#'+other.id} onClick={close}>打开话题 ↗</a></div>
    <p>{why.join('  /  ') || (linked?'已确认的双链':'手动选择的话题')}</p>
    {match.excerpts.map((text,i)=><div className="topic-quote" key={i}><small>{i?'对方原文':'起点原文'}</small><ReadingQuote text={text}/></div>)}
    {outdated && <p>原文已更新。双链仍保留，旧判断已隐藏。</p>}
    {verdict && <p className="topic-verdict"><b>{verdict.relation}</b>　{verdict.reason}</p>}
    {error && <p role="alert">{error}</p>}
    <p>点击「模型判断」仅发送以上两段给已配置的模型，可能计费。</p>
    <div className="topic-actions">
      <button onClick={()=>busy?(pending.current?.abort(),setBusy(false)):void act('check')}>{busy?'取消判断':'模型判断'}</button>
      <button onClick={()=>void act(link?'remove':'dismissed')}>{linked?'解除关联':link?'取消忽略':'忽略'}</button>
      {(!linked || outdated || answer) && <button className="link-action" onClick={()=>void act('linked')}>{linked?'更新关联':'建立双链'}</button>}
    </div>
  </section>
}
