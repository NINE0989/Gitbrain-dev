import {snapshots,verify,type Registry} from '../features/convergence/surfaces.ts'
import {connections,notify,pointPrefix,type Connection} from '../features/intelligence/points.ts'
import {TableKit} from '@tiptap/extension-table'
import {useEffect, useRef, useState} from 'react'
import {openDB, deleteDB} from 'idb'
import {getSchema, type JSONContent} from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import type {Branch, RecordEntry} from '@gitbrain/runtime'
import type {Version} from '../store.ts'
import {Provenance,type Materials} from '../features/document/provenance.ts'
import {draftKey, title as demoTitle, unsaved, type Draft} from '../features/document/workspace.ts'
// @ts-expect-error The same runtime validators run in the JavaScript dsh host.
import {validateLayout, validateSnapshot} from '../../../dsh/archive.mjs'

type Card = {id:string; parent?:string; x:number; y:number; order?:number}
type SavedNode = {card:Card; versions:Version[]; branches:Branch[]; draft?:Draft}
type Snapshot = {format:1; root:string; nodes:SavedNode[]; decisions:RecordEntry[]; points?:Connection[]}
type Summary = {id:string; title:string; created:number; count:number}
const dbName = (id:string) => id === 'demo' ? 'gitbrain-demo-v1' : 'gitbrain-topic-'+id
const draftName = (id:string) => draftKey + (id === 'demo' ? '' : ':'+id)
const branchPrefix = (id:string) => 'gitbrain:branch:1:'+id+':'
const canvasPrefix = (id:string) => 'gitbrain:canvas:'+id+':'
const decisionKey = (id:string) => 'gitbrain:decisions:1:'+id
const recentKey = (id:string) => 'gitbrain:recent:'+id

class ArchiveError extends Error {}

function validate(data:Snapshot) {
  try {
    validateSnapshot(data)
    const schema = getSchema([Provenance,TableKit,StarterKit.configure({underline:false})])
    for (const {draft,versions} of data.nodes) {
      if (draft) schema.nodeFromJSON(draft.body).check()
      for (const v of versions) if (v.content) schema.nodeFromJSON(v.content.body).check()
    }
  } catch {
    throw new ArchiveError('画布格式不兼容或记录不完整，无法安全复制。')
  }
}

// Settings live outside Board's context. Keep only the mounted canvas and
// recheck its live editors after the asynchronous history reads.
type View = {root:string;registry:Registry;ids:string[];blocked:boolean}
let mounted:View|undefined
export function registerArchiveView(view:View) {
  mounted = view
  return ()=>{if (mounted===view) mounted=undefined}
}
function guard(root:string) {
  const view = mounted
  if (!view || view.root!==root || view.blocked) throw new ArchiveError('请先等画布加载完毕，并完成或取消当前收束。')
  const {registry,ids} = view
  if (ids.some(id=>!registry.has(id))) throw new ArchiveError('节点还在加载，请稍后重试。')
  const before = snapshots(registry,ids)
  if (before.some(n=>n.locked)) throw new ArchiveError('节点正在写入、保存或等待处理。请检查节点，完成后再备份。')
  return async()=>{
    try {
      await verify(registry,before,ids)
      if (view!==mounted) throw Error()
    } catch {
      throw new ArchiveError('画布已变化，请核对最新内容后重新备份。')
    }
  }
}

// Read only entries owned by this canvas. Missing histories are an error,
// never a reason to create an empty document in place of the missing node.
async function historyOf(id:string):Promise<Version[]> {
  const db = await openDB(dbName(id),undefined,{upgrade(_db,_old,_next,tx) { tx.abort() }})
  try { return await db.getAll('versions') }
  finally { db.close() }
}
function records<T extends {id:string}>(names:string[],prefix:string) {
  return names.filter(name => name.startsWith(prefix)).map(name=>{
    const row:T = JSON.parse(localStorage.getItem(name)!)
    if (prefix+row.id !== name) throw new ArchiveError('本地记录有变动，请刷新画布再试。')
    return row
  })
}
function hasImage(node?:JSONContent):boolean {
  return !!node && (node.type==='image' || !!node.content?.some(hasImage))
}
export async function takeSnapshot(root:string):Promise<Snapshot> {
  const names = Object.keys(localStorage)
  const layout = records<Card>(names,canvasPrefix(root))
  const cards = [layout.find(c=>c.id===root) ?? {id:root,x:0,y:0},
    ...layout.filter(c=>c.id!==root).sort((a,b)=>(a.order??0)-(b.order??0))]
  validateLayout(root,cards)
  if (cards.some(c=>c.id!==root && names.includes(recentKey(c.id)))) throw new ArchiveError('节点归属不明确，无法备份。')
  const nodes = await Promise.all(cards.map(async card=>{
    const versions = await historyOf(card.id)
    const key = draftName(card.id)
    const own = sessionStorage.getItem(key)
    if (!own && unsaved.has(key)) throw new ArchiveError('有草稿暂存失败，请先保存为版本。')
    const raw = own ?? localStorage.getItem('gitbrain:recovery:'+key)
    const draft:Draft|undefined = raw ? JSON.parse(raw) : undefined
    if (draft && draft.base !== versions.length) throw new ArchiveError('草稿与版本不一致，请先核对本地文稿。')
    if (hasImage(draft?.body) || versions.some(v=>hasImage(v.content?.body)))
      throw new ArchiveError('此画布的正文或历史版本含图片。请在对应节点导出 Markdown 和图片，画布备份暂不包含图片。')
    return {card,versions,draft,branches:records<Branch>(names,branchPrefix(card.id))}
  }))
  const snapshot:Snapshot = {format:1,root,nodes,decisions:JSON.parse(localStorage.getItem(decisionKey(root)) ?? '[]')}
  const points = connections().filter(link=>link.from.topic===root && link.to.topic===root)
  if (points.length) snapshot.points = points
  validate(snapshot)
  return snapshot
}

export async function restoreCopy(snapshot:Snapshot) {
  validate(snapshot)
  const {root,nodes,decisions,points=[]} = structuredClone(snapshot)
  const ids = new Map(nodes.map(n=>[n.card.id,crypto.randomUUID()]))
  const newRoot = ids.get(root)!
  const created:string[] = []
  const written:[Storage,string][] = []
  function save(storage:Storage,key:string,value:unknown) {
    if (storage.getItem(key) !== null) throw new ArchiveError('副本地址已被使用，请重新恢复。')
    storage.setItem(key,JSON.stringify(value))
    written.push([storage,key])
  }
  // All node references are local to the new copy. Branch and decision IDs
  // are scoped to their new node and topic respectively.
  function remap(ref:{node?:string}) {
    if (ref.node) ref.node = ids.get(ref.node)!
  }
  // Keep each trace key and its selection order. Only the node IDs in its
  // material list change, including references in older saved versions.
  function remapMaterials(materials?:Materials) {
    if (materials) for (const refs of Object.values(materials)) refs.forEach(remap)
  }
  try {
    for (const {card,versions,draft,branches} of nodes) {
      card.id = ids.get(card.id)!
      if (card.parent) card.parent = ids.get(card.parent)!
      const name = dbName(card.id)
      let fresh = false
      const db = await openDB(name,1,{upgrade(store) {
        store.createObjectStore('versions',{keyPath:'number'})
        fresh = true
      }})
      try {
        if (!fresh) throw new ArchiveError('副本地址已被使用，请重新恢复。')
        created.push(name)
        const tx = db.transaction('versions','readwrite')
        await Promise.all([tx.done,...versions.map(v=>{
          remapMaterials(v.content?.materials)
          v.evidence?.forEach(remap)
          return tx.store.add({...v,id:name})
        })])
      } finally { db.close() }
      save(localStorage,canvasPrefix(newRoot)+card.id,card)
      for (const branch of branches) save(localStorage,branchPrefix(card.id)+branch.id,branch)
      if (draft) {
        remapMaterials(draft.materials)
        draft.evidence.forEach(remap)
        save(localStorage,'gitbrain:recovery:'+draftName(card.id),draft)
        save(sessionStorage,draftName(card.id),draft)
      }
    }
    for (const [i,entry] of decisions.entries()) {
      remap(entry)
      decisions[i] = {...entry,documentId:newRoot}
      entry.sources.forEach(remap)
    }
    if (decisions.length) save(localStorage,decisionKey(newRoot),decisions)
    for (const link of points) {
      link.id = crypto.randomUUID()
      for (const point of [link.from,link.to]) {
        point.topic = newRoot
        remap(point)
      }
      save(localStorage,pointPrefix+link.id,link)
    }
    const first = nodes[0]!
    const label = first.draft?.title ?? first.versions.at(-1)?.content?.title ?? demoTitle
    // Publish the recent item last, only after all histories are durable.
    save(localStorage,recentKey(newRoot),{id:newRoot,title:(label.trim()||'未命名文稿')+' · 副本',time:Date.now()})
    window.dispatchEvent(new Event('gitbrain:recent'))
    if (points.length) notify()
    return newRoot
  } catch (error) {
    for (const [storage,key] of written) storage.removeItem(key)
    await Promise.allSettled(created.map(name=>deleteDB(name)))
    throw error
  }
}

async function request<T>(action:string, data:object = {}):Promise<T> {
  const response = await fetch('./archive',{method:'POST',
    headers:{'content-type':'application/json','x-gitbrain':'panel'},
    body:JSON.stringify({action,...data})})
  const result = await response.json()
  if (!response.ok) throw new ArchiveError(result.error || '无法访问备份，请稍后再试。')
  return result
}

export function Archive({topic,onOpen}:{topic:string;onOpen?:()=>void}) {
  const [items,setItems] = useState<Summary[]>([])
  const [busy,setBusy] = useState('')
  const [status,setStatus] = useState('')
  const [problem,setProblem] = useState('')
  const [copy,setCopy] = useState('')
  const [confirm,setConfirm] = useState('')
  const locked = useRef(false)
  async function run(label:string, action:()=>Promise<void>) {
    if (locked.current) return
    locked.current = true
    setBusy(label)
    setStatus('')
    setProblem('')
    setConfirm('')
    setCopy('')
    try {await action()}
    catch (error) {
      setProblem(error instanceof ArchiveError ? error.message : '操作失败，请检查 dsh 连接及浏览器存储空间后刷新列表。')
    } finally {setBusy('');locked.current = false}
  }
  const refresh = ()=>run('正在读取备份…',async()=>setItems(await request<Summary[]>('list')))
  useEffect(()=>{void refresh()},[])
  function backup() {
    void run('正在备份…',async()=>{
      const recheck = guard(topic)
      const snapshot = await takeSnapshot(topic)
      await recheck()
      const item = await request<Summary>('save',{snapshot})
      setItems(rows=>[item,...rows])
      setStatus('已在 dsh 中保存 '+item.count+' 个节点。')
    })
  }
  function restore(id:string) {
    void run('正在恢复…',async()=>{
      const recovered = await restoreCopy(await request<Snapshot>('restore',{id}))
      setCopy(recovered)
      setStatus('副本已加入最近话题。')
    })
  }
  function remove(id:string) {
    void run('正在删除…',async()=>{
      await request('delete',{id})
      setItems(rows=>rows.filter(row=>row.id!==id))
      setStatus('已删除这份备份，原画布和副本仍保留。')
    })
  }
  return <section className="display-settings gb-archive">
    <style>{`
      .gb-archive{gap:12px;line-height:1.6;overflow-wrap:anywhere}
      .gb-archive p,.gb-archive small{font-size:var(--small-size);color:inherit;margin:0}
      .gb-archive .line{flex-wrap:wrap;gap:5px}
      .gb-archive .line button{margin:0;white-space:normal}
      .gb-archive [role=alert]{border-left:3px solid;padding-left:10px;font-weight:550}
      .gb-archive .archive-items{min-width:0;max-height:36dvh;overflow-y:auto;overscroll-behavior:contain}
      .gb-archive .archive-item{padding:12px 0;border-top:1px solid #8883}
      .gb-archive .archive-item strong{display:block;font-weight:550}
      .gb-archive .archive-item .line{margin-top:6px;justify-content:start}
    `}</style>
    <div className="line"><strong>dsh 画布备份</strong>
      <button disabled={!!busy} onClick={refresh}>刷新列表</button>
    </div>
    <p>备份保存在 dsh 主机，同一数据目录的配置可共享。恢复时会在当前浏览器创建副本，原画布保持不变。</p>
    {topic && <>
      <p>备份版本、暂存草稿、布局、分支标记与问答、决策及画布内的双链。跨话题链接不随副本恢复。含图片请改用 Markdown 导出。生成结束后可备份，限 8 MiB。</p>
      <div className="line"><button className="primary" onClick={backup} disabled={!!busy}>备份当前画布</button></div>
    </>}
    {problem && <p role="alert">{problem}</p>}
    <div role="status">{busy || status}
      {copy && <button className="primary" onClick={()=>{onOpen?.(); location.hash=copy}}>打开副本</button>}
    </div>
    {!busy && !problem && !items.length && <p>暂无备份。打开话题后，可在这里备份整份画布。</p>}
    {!!items.length && <div className="archive-items">
      {items.map(item=><div className="archive-item" key={item.id}>
        <strong>{item.title}</strong>
        <small>{new Date(item.created).toLocaleString('zh-CN')} · {item.count} 个节点</small>
        {confirm===item.id ? <>
          <p>永久删除这份 dsh 备份？</p>
          <div className="line"><button onClick={()=>setConfirm('')}>取消</button>
            <button className="danger" onClick={()=>remove(item.id)}>确认删除</button></div>
        </> : <div className="line">
          <button disabled={!!busy} onClick={()=>restore(item.id)}>恢复为副本</button>
          <button disabled={!!busy} onClick={()=>setConfirm(item.id)}>删除备份</button>
        </div>}
      </div>)}
    </div>}
  </section>
}
