import {useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {diffLines} from 'diff'
import {drawPage,pdfReader,imagePreview,upload,fetchFile,exportFile} from './files.js'

const $=id=>document.getElementById(id)
const when=stamp=>new Date(stamp).toLocaleString('zh-CN')
const tabs=['草稿','历史版本','分支比较','附件阅读','导出']
function Diff({before,after}){
  const changes=diffLines(before,after,{maxEditLength:1200})
  return changes?<pre className="nb-diff">{changes.map((change,i)=>{
    const Tag=change.added?'ins':change.removed?'del':'span'
    return <Tag key={i}>{change.value}</Tag>
  })}</pre>:<div className="nb-columns"><pre>{before}</pre><pre>{after}</pre></div>
}
function Versions({api,items,history,reload,close,run}){
  const [node,choose]=useState('answer')
  const [entry,view]=useState()
  const [confirm,setConfirm]=useState('')
  const rows=items.filter(x=>history?x.kind==='version'&&x.node===node:x.kind==='draft')
  const show=row=>run(async()=>{
    const data=await api.call({op:'read',id:row.id})
    view({...row,...data});setConfirm('')
  })
  const exists=entry&&api.ids().includes(entry.node)
  const current=exists?api.read(entry.node):''
  const matches=entry?.request&&api.current().branches.some(b=>b.request===entry.request&&b.status==='review')
  return <>
    {history&&<select aria-label="历史节点" value={node} onChange={e=>{choose(e.target.value);view(null)}}>
      {api.ids().map(id=><option key={id} value={id}>{api.title(id)}</option>)}</select>}
    {!rows.length&&<small>{history?'该节点还没有旧版本。保存修改后，原文会出现在这里。':'暂无草稿。编辑后稍等片刻，草稿会自动保存在本机。'}</small>}
    <div className="nb-rows">{rows.map(x=>
      <button key={x.id} aria-pressed={entry?.id===x.id} onClick={()=>show(x)}>
        {api.ids().includes(x.node)?api.title(x.node):'已移除节点'}{x.request?' · 审阅':''} · v{x.revision} · {when(x.stamp)}
      </button>)}</div>
    {entry&&<>
      <small>红色为当前内容，绿色为所选版本。恢复只进入编辑区，保存后生成新版本。</small>
      <Diff before={current} after={entry.body}/>
      {exists&&(!entry.request||matches)&&<button className="primary" onClick={()=>run(async()=>{
        if(entry.request)api.recover(entry)
        else api.restore(entry.node,entry.body,history?null:entry.id)
        close()
      })}>恢复到编辑区</button>}
      {entry.request&&!matches&&<small>原提案已结束，仍可复制草稿内容。</small>}
      {!history&&<button onClick={()=>confirm===entry.id?run(async()=>{
        await api.call({op:'drop',id:entry.id});view(null);await reload()
      }):setConfirm(entry.id)}>{confirm===entry.id?'确认删除草稿':'删除草稿'}</button>}
    </>}
  </>
}

function Compare({api,run,close}){
  const [ids,setIds]=useState(api.ids().slice(0,2))
  const [idea,write]=useState('')
  const [reason,explain]=useState('')
  const [target,setTarget]=useState('answer')
  const [preview,show]=useState(null)
  const [saved,recorded]=useState(false)
  function select(id){
    const next=ids.includes(id)?ids.filter(key=>key!==id):[...ids,id]
    setIds(next);show(null);recorded(false)
    if(!next.includes(target))setTarget(next[0]||'')
  }
  return <>
    <div className="nb-rows">{api.ids().map(id=><button key={id} aria-pressed={ids.includes(id)}
      onClick={()=>select(id)}>{ids.includes(id)?'✓ ':''}{api.title(id)}</button>)}</div>
    {ids.length<2?<p>请至少选择两个节点。</p>:<>
      <div className="nb-columns">{ids.map(id=><div key={id}><strong>{api.title(id)}</strong><pre>{api.read(id)}</pre></div>)}</div>
      <textarea aria-label="我的判断" rows={3} placeholder="写下共同点、分歧或你的判断…" value={idea} maxLength={32000}
        onChange={e=>{write(e.target.value);show(null);recorded(false)}}/>
      <input aria-label="判断理由" placeholder="记录为决策时填写理由" value={reason} onChange={e=>{explain(e.target.value);recorded(false)}}/>
      <div className="nb-row">
        <button disabled={saved||!idea.trim()||!reason.trim()} onClick={()=>run(async()=>{
          await api.record(ids,idea,reason);recorded(true)
        })}>{saved?'已记录':'记为决策'}</button>
        <select aria-label="写入目标" value={target} onChange={e=>{setTarget(e.target.value);show(null)}}>
          {ids.map(id=><option key={id} value={id}>{api.title(id)}</option>)}</select>
        <button disabled={!idea.trim()} onClick={()=>show(api.read(target))}>预览写入</button>
      </div>
      {preview!==null&&<>
        <Diff before={preview} after={preview+'\n\n'+idea.trim()}/>
        <small>只追加到所选目标。保存会使未处理提案过期。</small>
        <div className="nb-row"><button onClick={()=>show(null)}>取消写入</button>
          <button className="primary" onClick={()=>run(async()=>{
            if(preview!==api.read(target))throw Error('文稿已变化，请重新预览')
            await api.apply(target,preview+'\n\n'+idea.trim());close()
          })}>确认写入</button></div>
      </>}
    </>}
  </>
}

function Reader({file}){
  const canvas=useRef(null)
  const [page,go]=useState(1)
  const [count,total]=useState(0)
  const [text,setText]=useState('')
  const [error,fail]=useState('')
  const [doc,setDoc]=useState(null)
  useEffect(()=>{
    let alive=true,task
    async function open(){
      if(file.kind==='pdf'){
        task=pdfReader(file.bytes)
        const pdf=await task.promise
        if(alive){total(pdf.numPages);setDoc(pdf)}
      }else if(['txt','md'].includes(file.kind))setText(new TextDecoder('utf8',{fatal:true}).decode(file.bytes))
      else await imagePreview(file.bytes,canvas.current)
    }
    open().catch(()=>alive&&fail('文件损坏、加密或格式不受支持'))
    return ()=>{alive=false;task?.destroy()}
  },[file])
  useEffect(()=>{
    if(!doc)return
    let alive=true
    setText('');fail('')
    drawPage(doc,page,canvas.current).then(t=>{if(alive)setText(t||'本页未提取到文字，可查看上方页面。')})
      .catch(()=>alive&&fail('此页无法显示'))
    return ()=>{alive=false}
  },[doc,page])
  return <>
    {count>0&&<div className="nb-row"><button disabled={page<=1} onClick={()=>go(page-1)}>上一页</button>
      <span>{page} / {count}</span><button disabled={page>=count} onClick={()=>go(page+1)}>下一页</button></div>}
    {error&&<p role="alert">{error}</p>}
    {!['md','txt'].includes(file.kind)&&<canvas ref={canvas} key={page} aria-label="附件预览"/>}
    {text&&<pre>{text}</pre>}
  </>
}
function Attachments({api,items,reload,run}){
  const [file,view]=useState(null)
  const [remove,ask]=useState('')
  async function importFile(f){
    if(!f)return
    if(f.size>8388608)throw Error('附件上限 8 MB')
    const kind=f.name.split('.').pop().toLowerCase().replace(/^jpg$/,'jpeg')
    if(!['png','jpeg','webp','pdf','md','txt'].includes(kind))throw Error('请选择 PDF、图片、Markdown 或 TXT')
    const bytes=new Uint8Array(await f.arrayBuffer())
    const {id}=await upload(api.call,f.name,kind,bytes)
    await reload();view({id,kind,bytes})
  }
  return <>
    <small>仅存入本地工作区，不发送给 AI。支持 PDF、PNG、JPEG、WebP、Markdown 和 TXT，每份不超过 8 MB。</small>
    <input type="file" aria-label="导入附件" accept=".pdf,.png,.jpeg,.jpg,.webp,.md,.txt" onChange={e=>{
      const f=e.target.files[0];e.target.value='';run(()=>importFile(f))
    }}/>
    <div className="nb-rows">{items.filter(x=>!['draft','version'].includes(x.kind)).map(x=>
      <button key={x.id} aria-pressed={file?.id===x.id} onClick={()=>run(async()=>{
        view({...x,bytes:await fetchFile(api.call,x.id)})
      })}>{x.title}</button>)}</div>
    {file&&<><button onClick={()=>remove===file.id?run(async()=>{
      await api.call({op:'drop',id:file.id});view(null);await reload()
    }):ask(file.id)}>{remove===file.id?'确认删除附件':'删除附件'}</button>
    <Reader key={file.id} file={file}/></>}
  </>
}

function Export({api,run}){
  const [choice,choose]=useState('answer')
  const [path,setPath]=useState('')
  const ids=choice==='all'?api.ids():[choice]
  const markdown=ids.map(id=>'# '+api.title(id)+'\n\n'+api.read(id)).join('\n\n---\n\n')
  return <>
    <select aria-label="导出范围" value={choice} onChange={e=>{choose(e.target.value);setPath('')}}>
      <option value="all">全部节点</option>
      {api.ids().map(id=><option key={id} value={id}>{api.title(id)}</option>)}
    </select>
    <small>导出当前编辑区正文，不含待审修改、附件和决策。PDF 按文本分页，公式保留源码。</small>
    <div className="nb-row">{['md','pdf'].map(fmt=><button key={fmt} onClick={()=>run(async()=>{
      setPath(await exportFile(api.call,api.current().title,fmt,markdown,api.local))
    })}>导出 {fmt==='md'?'Markdown':'PDF'}</button>)}</div>
    {path&&<output>{path}</output>}<pre>{markdown}</pre>
  </>
}

function Library({api,initial,close}){
  const dialog=useRef(null)
  const [tab,select]=useState(initial)
  const [items,load]=useState([])
  const [busy,lock]=useState(false)
  const [error,fail]=useState('')
  async function run(action){
    if(busy)return
    lock(true);fail('')
    try{await action()}catch(e){fail(e.message)}finally{lock(false)}
  }
  async function reload(){
    await api.flush()
    const result=await api.call({op:'list'})
    load(result.items)
    api.badge(result.items)
  }
  useEffect(()=>{
    const el=dialog.current
    el.showModal();run(reload)
    return ()=>el.close()
  },[])
  const props={api,items,run,reload,close}
  return <dialog ref={dialog} className="notebook" aria-label="文稿工具" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <header><strong>文稿工具</strong><button disabled={busy} aria-label="关闭文稿工具" onClick={close}>关闭</button></header>
    <fieldset disabled={busy}><nav className="nb-row">{tabs.map((t,i)=><button aria-pressed={i===tab} key={t} onClick={()=>{select(i);fail('')}}>{t}</button>)}</nav>
      {busy&&<small role="status">处理中…</small>}{error&&<p role="alert">{error}</p>}
      {tab<2?<Versions key={tab} {...props} history={tab===1}/>:tab===2?<Compare {...props}/>:tab===3?<Attachments {...props}/>:<Export {...props}/>}
    </fieldset>
  </dialog>
}

export function library(api){
  const host=createRoot($('library-root'))
  const slots=new Map()
  let queue=Promise.resolve()
  function badge(items){
    const n=items.filter(i=>i.kind==='draft').length
    $('library').textContent=n?'文稿工具 · '+n+' 份草稿':'文稿工具'
  }
  const flush=()=>{
    for(const slot of slots.values())if(slot.timer)slot.send()
    return queue
  }
  function draft(node,body,request,title){
    const board=api.current(),key=request||node
    let slot=slots.get(key)
    if(!slot){slot={id:crypto.randomUUID()};slots.set(key,slot)}
    clearTimeout(slot.timer)
    const args={op:'draft',node,body,request,title,revision:board.revision,id:slot.id}
    slot.send=()=>{
      slot.timer=null
      queue=queue.then(async()=>{
        if(api.current().workspace!==board.workspace)return
        await api.call(args)
        if(api.current().workspace===board.workspace)api.status('草稿已保存在本机')
      }).catch(e=>api.status('草稿未保存 · '+e.message))
    }
    slot.timer=setTimeout(slot.send,450)
  }
  window.addEventListener('pagehide',flush)
  $('library').onclick=()=>{
    const session=api.current().workspace
    const call=args=>{
      if(api.current().workspace!==session)throw Error('画布已切换')
      return api.call(args)
    }
    const recover=entry=>{
      slots.set(entry.request,{id:entry.id})
      window.dispatchEvent(new CustomEvent('gb-recover',{detail:entry}))
    }
    const restore=(node,body,id)=>{
      api.restore(node,body,id)
      if(id)slots.set(node,{id})
      else draft(node,body)
    }
    host.render(<Library initial={0} close={()=>host.render(null)} api={{...api,call,recover,restore,badge,flush}}/>)
  }
  return {draft,flush,opened(){
    for(const slot of slots.values())clearTimeout(slot.timer)
    slots.clear()
    api.call({op:'list'}).then(data=>{if(data.workspace===api.current()?.workspace)badge(data.items)}).catch(()=>{})
  },async clear(key){
    const slot=slots.get(key)
    if(!slot)return
    clearTimeout(slot.timer);slots.delete(key)
    await api.call({op:'drop',id:slot.id}).catch(()=>{})
    api.call({op:'list'}).then(data=>{if(data.workspace===api.current()?.workspace)badge(data.items)}).catch(()=>{})
  }}
}
