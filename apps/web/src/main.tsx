import {UpdateCenter} from './adapters/Updates.tsx'
import type { Version } from './store.ts'
import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { EditorContent, useEditor } from '@tiptap/react'
import { createPortal } from 'react-dom'
import { Board, type NodeProps } from './Board.tsx'
import { Topics, remember } from './Topics.tsx'
import {ParagraphSources} from './features/document/ParagraphSources.tsx'
import { Outline, SectionButtons } from './features/document/Outline.tsx'
import { documentExtensions } from './features/document/editor.ts'
import { QuotePreview } from './features/document/QuotePreview.tsx'
import { parseMarkdown, markdownOf, formulas, recoverTables } from './features/document/markdown.ts'
import { useWriter } from './features/document/Writer.tsx'
import { Icon } from './icons.tsx'
import { BranchMarks, isActive, useBranches, type Branch } from './features/document/branches.ts'
import { MarkPalette } from './features/document/MarkPalette.tsx'
import type { Turn } from './features/document/context.ts'
import { useSelection, type Scope } from './features/document/Manuscript.tsx'
import { ArchivedAnswers, History, Overlay } from './features/document/Panels.tsx'
import { Assistant } from './features/document/Assistant.tsx'
import { cleanTitle, clipKey, dirty, draftKey, fromHead, persistDraft, loadClips, loadDraft,
  type Draft } from './features/document/workspace.ts'
import {openBranches} from '@gitbrain/runtime'
import { integrationTarget } from './features/convergence/integration.ts'
import { LocalReview, ReviewSlot } from './features/convergence/LocalReview.tsx'
import { useSurface, writeTo, evidence } from './features/convergence/surfaces.ts'
import {keepSources,referenceSet,traceInsertion,usedMaterials,withSources} from './features/document/provenance.ts'
import { currentQuery } from './features/document/context.ts'
import {useKnowledgePoints} from './features/intelligence/useKnowledgePoints.ts'
import '@fontsource-variable/google-sans-flex/standard.css'
import '@fontsource-variable/noto-sans-sc'
import './style.css'
import './canvas.css'
import './display.css'
import './features/convergence/converge.css'
import './features/convergence/compare.css'
import { downloadNode, localImages, storeImages, insertImages, imageTypes } from './features/media/images.ts'
import './features/media/media.css'

// Links stay editable in the manuscript. Ctrl/Cmd-click follows them there.
document.addEventListener('click',event=>{
  if (!(event.target instanceof Element)) return
  const link=event.target.closest<HTMLAnchorElement>('.prose a, .answer-prose a')
  if (!link) return
  event.preventDefault()
  if (!link.closest('.answer-prose') && !event.ctrlKey && !event.metaKey) return
  if (['https:','http:'].includes(link.protocol)) window.open(link.href,'_blank','noopener,noreferrer')
},true)

type View = { mode:'sources';pos:number } | { mode: 'assist'; scope: Scope } | { mode: 'history' }
const extensions = [...documentExtensions, BranchMarks, Outline, ReviewSlot]

function NodeEditor({ id, synthesis, parent, origin, citation, inspect, reveal, present, initial, doc, prompt, takeFiles, current, child, overview, focus, setFocus, followSource, fork, collapsed, folds, fold, expand }: NodeProps) {
  const locked=synthesis.locked.has(id)
  const review=synthesis.task?.plan.current===id?synthesis.review:undefined
  const anchor=synthesis.task?.plan.anchor
  const replacing=!!review && synthesis.reviewing && !anchor
  const visibleReview=!!review && synthesis.reviewing
  const wasReviewing=useRef(false)
  const picking=!!synthesis.choices
  const suffix = id === 'demo' ? '' : ':' + id
  const [versions, setVersions] = useState(initial)
  const head = versions[0]!
  const [draft, setDraft] = useState(() => loadDraft(head,draftKey+suffix))
  const [legacy] = useState(()=>loadClips(clipKey+suffix))
  const [source,setSource] = useState<string|null>(null)
  const [view, setView] = useState<View>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [previous, setPrevious] = useState<Draft>()
  const [, setClock] = useState(0)
  const active = useRef(false)
  const picker=useRef<HTMLInputElement>(null)
  const sourceField=useRef<HTMLTextAreaElement>(null)
  const changed = dirty(draft, head)
  const stale = draft.base !== head.number
  const assisting = view?.mode === 'assist'

  const editor = useEditor({
    extensions, content: draft.body, immediatelyRender: true,
    editorProps: { attributes: { 'aria-label': '文稿正文', role: 'textbox', 'aria-multiline': 'true', 'aria-readonly':String(locked),
      spellcheck: 'false', class: 'prose' } },
    onTransaction: () => setClock(n => n + 1),
    onUpdate({ editor }) {
      setView(v => v?.mode === 'assist' ? undefined : v)
      const body = editor.getJSON()
      setDraft(d => ({ ...d, body, source:undefined }))
      setPrevious(undefined)
    }
  })
  useLayoutEffect(()=>{
    const justClosed=wasReviewing.current && !visibleReview
    wasReviewing.current=visibleReview
    if (!justClosed || !current || focus) return
    // A discarded long proposal may leave the shortened node above the camera.
    const rect=editor.view.dom.closest('.paper')?.getBoundingClientRect()
    if (rect && (rect.bottom<120 || rect.top>innerHeight-80)) reveal()
  },[visibleReview,current,focus,editor,reveal])
  useEffect(()=>{
    if (!current || focus) return
    const node=editor.view.dom
    let frame=0
    function revealCaret() {
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>{
        if (editor.isDestroyed || !editor.isFocused || !editor.state.selection.empty || editor.view.composing) return
        const {top,bottom}=editor.view.coordsAtPos(editor.state.selection.head)
        if (bottom>top) node.dispatchEvent(new CustomEvent('gitbrain:reveal',{bubbles:true,detail:{top,bottom}}))
      })
    }
    node.addEventListener('input',revealCaret)
    node.addEventListener('keyup',revealCaret)
    return ()=>{
      cancelAnimationFrame(frame)
      node.removeEventListener('input',revealCaret)
      node.removeEventListener('keyup',revealCaret)
    }
  },[current,editor,focus])
  useLayoutEffect(()=>{
    if (editor.isEditable===locked) editor.setEditable(!locked,false)
    if (locked || picking) setView(undefined)
  },[editor,locked,picking])
  const branches = useBranches(editor,id)
  useKnowledgePoints(editor,id,draft.body,locked || picking || source!==null || stale)
  useEffect(()=>{recoverTables(editor)},[editor])
  const currentFork=useRef(fork)
  currentFork.current=fork
  const writer = useWriter(editor,draft,setDraft,prompt,locked,takeFiles,
    !current || focus || collapsed || source!==null || stale || picking)
  useEffect(()=>{if (!child) remember(id,draft.title)},[id,draft.title,child])
  useEffect(()=>{if (!current || collapsed) setView(undefined)},[current,collapsed])
  useEffect(()=>{if (collapsed) setSource(null)},[collapsed])
  const readTop=useRef(0)
  useLayoutEffect(()=>{
    if (source===null) editor.view.dom.closest('main')?.scrollTo(0,readTop.current)
  },[source===null,editor])
  function toggleSource() {
    if (locked) return
    expand()
    if (source===null) readTop.current=editor.view.dom.closest('main')?.scrollTop ?? 0
    writer.interrupt()
    setView(undefined)
    setSource(source===null ? draft.source ?? markdownOf(editor) : null)
  }
  const branch=assisting ? branches.rows.find(b=>isActive(editor.state.doc,b) &&
    b.from===view.scope.from && b.to===view.scope.to) : undefined
  function openBranch(row:Branch,reveal=false) {
    const snapshot=editor.state.doc
    if (locked || !isActive(snapshot,row)) return
    writer.interrupt()
    const {from,to,text}=row
    setView({mode:'assist',scope:{from,to,text,head:to,snapshot,reopen:true}})
    if (reveal) expand()
    if (reveal) requestAnimationFrame(()=>{
      if (editor.isDestroyed || editor.state.doc!==snapshot) return
      const rect=editor.view.coordsAtPos(from)
      const main=editor.view.dom.closest('main')!
      if (!focus) {
        main.dispatchEvent(new CustomEvent('gitbrain:reveal',{bubbles:true,detail:{top:rect.top,align:true}}))
        return
      }
      const bounds=main.getBoundingClientRect()
      main.scrollBy(0,(rect.top-bounds.top-bounds.height*.3)*main.offsetHeight/bounds.height)
    })
  }
  useSelection(editor, !locked && !picking && source===null && (!view || assisting), (scope,branchId)=>{
    const existing=branches.rows.find(b=>b.id===branchId)
    if (scope) {
      writer.interrupt()
      setView({mode:'assist',scope})
    } else if (existing) openBranch(existing)
    else if (assisting) close()
  })
  useLayoutEffect(()=>{
    setFailed(!persistDraft(draftKey+suffix,changed ? draft : null))
  },[draft,suffix,changed])
  useEffect(() => {
    if (!message) return
    const id = window.setTimeout(() => setMessage(''), 3500)
    return () => window.clearTimeout(id)
  }, [message])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!current || e.isComposing) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!view && !locked && !document.querySelector('dialog[open]')) void save()
      }
      if (e.key !== 'Escape' || document.querySelector('dialog[open]') || (synthesis.reviewing && !assisting)) return
      if (assisting) {
        e.preventDefault()
        close()
        if (editor.state.doc===view.scope.snapshot) editor.commands.setTextSelection(view.scope.from)
        editor.view.focus()
      }
      else if (source!==null) toggleSource()
      else if (focus) setFocus(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const markdown = () => '# ' + cleanTitle(draft.title) + '\n\n' + (draft.source ?? markdownOf(editor))
  const images=localImages(draft.body)
  async function download(archive=false) {
    try {await downloadNode(draft.title,markdown(),images,archive)}
    catch(error) {setMessage(error instanceof Error?error.message:'导出失败，请检查本机存储。')}
  }
  async function addImages(files:FileList,pos?:number) {
    if (!files.length || locked || picking) return
    writer.interrupt()
    const before=editor.state.doc, field=sourceField.current
    const point=field?.selectionStart ?? pos ?? editor.state.selection.from
    try {
      const added=await storeImages(Array.from(files))
      if (editor.isDestroyed || !editor.isEditable || before!==editor.state.doc || field!==sourceField.current)
        throw Error('正文已变化，请重新选择插入位置。')
      expand()
      if (field) {
        const md=added.map(({attrs})=>'!['+attrs.alt+']('+attrs.src+')').join('\n\n')
        field.setRangeText(md,point,point,'end')
        changeSource(field.value)
        field.focus()
      } else insertImages(editor,added,point)
    } catch(error) {setMessage(error instanceof Error?error.message:'无法插入图片，请检查本机存储。')}
  }
  function changeSource(value:string) {
    setSource(value)
    editor.commands.setContent(keepSources(editor,parseMarkdown(editor,value)),{emitUpdate:false})
    const body=editor.getJSON()
    setDraft(d=>({...d,body,source:value}))
    setPrevious(undefined)
  }
  const insertButton=<button disabled={locked || picking} title="插入图片到正文" aria-label="插入图片"
    onMouseDown={e=>e.preventDefault()} onClick={()=>picker.current?.click()}><Icon name="image" size={19}/></button>
  async function save() {
    if (locked || active.current || !changed || stale || view || editor.view.composing) return
    writer.interrupt()
    active.current = true
    setBusy(true)
    try {
      const next = await doc.publish(head, { title: draft.title, body: draft.body, materials:usedMaterials(draft.body,draft.materials), directions:draft.directions, source:draft.source },
        draft.source ?? markdownOf(editor), draft.evidence, draft.restoredFrom)
      setVersions(v => [next, ...v])
      setDraft(d => ({ ...d, base: next.number, restoredFrom: undefined,
        evidence: d.evidence.slice(draft.evidence.length) }))
      setPrevious(undefined)
      setMessage('已保存为 v' + next.number)
    } catch {
      const rows = await doc.history().catch(() => versions)
      setVersions(rows)
      if (rows[0]?.number === head.number) setMessage('保存失败，草稿仍在，请先导出。')
    } finally { active.current = false; setBusy(false) }
  }
  function load(next: Draft) {
    writer.interrupt()
    setSource(null)
    editor.commands.setContent(next.body, { emitUpdate: false })
    setDraft(next)
  }
  function restore(v: Version) {
    setPrevious(draft)
    load({ ...fromHead(v), base: head.number, restoredFrom: v.number })
    setView(undefined)
    editor.view.dom.closest('main')?.scrollTo(0,0)
  }
  function close() {setView(undefined)}
  function removeBranch(id:string) {
    if (!branches.remove(id)) {setMessage('删除失败，请检查本地存储。');return}
    if (assisting) close()
    setMessage('已删除分支')
  }
  function apply(row:Branch,turn:Turn,append:boolean) {
    if (locked || !assisting || !turn.answer.trim()) return
    const {scope}=view
    if (scope.snapshot!==editor.state.doc || stale || !isActive(editor.state.doc,row) ||
      row.from!==scope.from || row.to!==scope.to) {
      setMessage('原文已变化，请重新核对。')
      close()
      return
    }
    const parsed=parseMarkdown(editor,turn.answer,true).content
    if (!parsed?.length) {setMessage('没有可以合并的正文。');return}
    const content=!append && parsed.length===1 && parsed[0]?.type==='paragraph'
      ? parsed[0].content ?? [] : parsed
    const target=append ? scope.snapshot.resolve(scope.to).after(1) : {from:scope.from,to:scope.to}
    const prior=editor.state.doc
    const set=referenceSet([{node:id,label:turn.question,revision:head.number,branch:row.id,
      text:scope.text+'\n\n'+turn.answer}],true)
    const ok=editor.chain().insertContentAt(target,content).command(({tr})=>{
      traceInsertion(tr,set)
      return true
    }).run()
    if (!ok || editor.state.doc.eq(prior)) {setMessage('无法合并，请检查选区和内容。');return}
    branches.merge(row,prior)
    setDraft(d=>({...d,materials:{...d.materials,[set.key]:set.refs},
      evidence:[...d.evidence,{label:turn.question,text:scope.text,inserted:turn.answer}]}))
    close()
    setMessage('已合并到草稿，可用 Ctrl + Z 撤销正文修改')
    requestAnimationFrame(()=>{if (!editor.isDestroyed) editor.commands.focus(undefined,{scrollIntoView:true})})
  }
  useSurface(id,{
    editor,
    fragments:()=>{
      const label=draft.title||'未命名文稿'
      const {passages}=currentQuery(editor.state.doc,label,[])
      return [
        {id:'title',node:id,label:'标题',text:label},
        ...passages.map((p,i)=>({id:String(i),node:id,label,text:p.text})),
        ...openBranches(branches.rows).map(b=>({id:'branch:'+b.id,node:id,label:label+' · '+b.text.slice(0,36),
          text:b.turns.map(t=>t.question+'\n'+t.answer).join('\n')}))
      ]
    },
    locate(hit,offset=0) {
      if(hit.id==='title') return
      setSource(null)
      expand()
      if(hit.id.startsWith('branch:')){
        const row=branches.rows.find(b=>hit.id==='branch:'+b.id)
        if(row) openBranch(row,true)
        return
      }
      let i=0,position=-1
      editor.state.doc.descendants((n,pos)=>{
        if(!n.isTextblock) return
        if(i++===Number(hit.id)) position=pos+1+Math.min(n.content.size,offset)
        return false
      })
      requestAnimationFrame(()=>{
        if(position<0 || editor.isDestroyed || position>editor.state.doc.content.size) return
        const root=editor.view.dom
        const shown=editor.view.domAtPos(position).node
        const block=shown instanceof HTMLElement ? shown : shown.parentElement
        block?.animate([{backgroundColor:'#fff0b6'},{backgroundColor:'transparent'}],{duration:2400})
        root.dispatchEvent(new CustomEvent('gitbrain:reveal',{bubbles:true,detail:{top:editor.view.coordsAtPos(position).top,align:true}}))
      })
    },
    body:anchor=>{
      const doc=editor.state.doc
      if (!anchor) return editor.getJSON()
      const start=doc.resolve(anchor.from),end=doc.resolve(anchor.to)
      if (start.sameParent(end) && start.parent.isTextblock)
        return {type:'doc',content:[start.parent.cut(start.parentOffset,end.parentOffset).toJSON()]}
      return undefined
    },
    integration:nodes=>integrationTarget(editor,nodes),
    read:()=>({id,parent,origin,title:draft.title,markdown:draft.source??markdownOf(editor),
      revision:head.number,branches:branches.rows,
      locked:busy || failed || stale || writer.running || branches.rows.some(row=>row.status==='pending') || editor.isDestroyed}),
    verify:async()=>!editor.isDestroyed && !editor.view.composing && (await doc.history())[0]?.number===head.number && present(),
    write(mode,value,refs,anchor,body,explicit) {
      const set=referenceSet(refs,explicit)
      const {before,branch}=writeTo(editor,branches.rows,mode,value,set,anchor,body)
      if (branch) branches.merge(branch,before)
      setSource(null)
      setDraft(d=>({...d,materials:{...d.materials,[set.key]:refs},evidence:[...d.evidence,...evidence(refs,value)]}))
      expand()
    },
    create(title,markdown,refs,body=parseMarkdown(editor,markdown,true),explicit) {
      const set=referenceSet(refs,explicit)
      const content={title,body:withSources(editor,body,set),materials:{[set.key]:refs}}
      currentFork.current({content,markdown,evidence:evidence(refs,markdown),
        quote:title,branch:'',turn:0},false)
    },
    reveal
  })
  const size = Array.from(editor.getText().replace(/\s/g, '')).length
  const status = failed ? '草稿未暂存' : stale ? '待核对' : changed ? '未保存' : '已保存'
  return <>
    {!locked && !picking && !view && source===null && !!branches.rows.length &&
      <MarkPalette editor={editor} branches={branches}/>}
    <input hidden type="file" ref={picker} multiple accept={imageTypes} aria-label="选择正文图片"
      onChange={e=>{if(e.target.files) void addImages(e.target.files);e.target.value=''}}/>
    {current && createPortal(<>
    {!focus && <header>
      <div className="save-state" title="版本保存在当前浏览器">
        <Icon name={changed ? 'pen' : 'check'} size={15}/>{status}</div>
      <nav className="switch" aria-label="工作视图">
        <button aria-pressed={!synthesis.choices && !synthesis.task} onClick={()=>{close();overview()}}><Icon name="board"/>画布</button>
        <button className="converge-trigger" aria-pressed={!!synthesis.choices || !!synthesis.task}
          disabled={!!synthesis.task && !synthesis.task.review}
          title="整理当前节点，或点选多个节点合成新稿" onClick={()=>{close();synthesis.picker(id)}}>
          <Icon name="converge"/>{synthesis.task?.review?'预览':'收束'}</button>
      </nav>
      <div className="actions">
          {insertButton}
          <button disabled={locked} title="Markdown 源码" aria-label="Markdown 源码" aria-pressed={source!==null} className="code-toggle"
            onClick={toggleSource}>&lt;/&gt;</button>
          <button disabled={!!synthesis.choices} title="专注写作" aria-label="专注写作" onClick={()=>{ expand(); writer.interrupt(); setFocus(true) }}><Icon name="focus"/></button>
          <button disabled={locked} title="版本历史" aria-label="版本历史" onClick={() => { writer.interrupt(); setView({ mode:'history' }) }}>
            <Icon name="history" size={19}/><span>v{head.number}</span></button>
          {!!images.size && <button title="打包 Markdown 和图片目录 (.zip)" aria-label="打包文稿和图片" onClick={()=>void download(true)}>
            <Icon name="archive" size={18}/></button>}
          <button title="导出当前节点为 Markdown，内嵌本地图片" aria-label="导出 Markdown" onClick={()=>void download()}>
            <Icon name="export" size={18}/><span>导出</span></button>
          <button className="primary save" aria-label={busy?'保存中':'保存'} disabled={locked || !changed || busy || stale} title="保存 (Ctrl / ⌘ + S)"
            onClick={() => void save()}>{busy ? '保存中' : '保存'}</button>
      </div>
    </header>}
    {focus && <div className="focus-tools">{insertButton}<button className="exit" onClick={() => { close(); setFocus(false) }}><Icon name="focus"/>退出专注</button></div>}
    </>,document.getElementById('gb-workspace')!)}
    <main data-unsaved={changed}>
      {branches.failed && <div className="notice" role="alert">分支未能保存到本机，请先复制需要保留的回答。</div>}
      {stale && <div className="notice" role="alert">原稿已变化，草稿仍保留。请先导出备份，再核对 v{head.number}。
        <button onClick={() => { writer.interrupt(); setView({ mode:'history' }) }}>查看版本</button></div>}
      {previous && <div className="notice">已加载 v{draft.restoredFrom}，保存前不会改动历史。
        <button disabled={locked} onClick={() => {load(previous); setPrevious(undefined)}}>撤销恢复</button></div>}
      <article onClick={e => { if (!locked && !picking && source===null && e.target === e.currentTarget) editor.commands.focus('end') }}>
        <div className={'title-wrap'+(formulas(draft.title).length?' with-math':'')}>
        <input className="title" readOnly={locked} autoFocus={!prompt && !draft.title} aria-label="文稿标题" placeholder="未命名文稿"
          value={draft.title} onChange={e => { writer.interrupt(); setDraft({ ...draft, title: e.target.value }); setPrevious(undefined) }}
          onKeyDown={e => { if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            if (source===null) editor.commands.focus('start')
            else e.currentTarget.closest('article')?.querySelector<HTMLTextAreaElement>('.md-source')?.focus() }}/>
        <span aria-hidden="true" className="title title-rendered"><QuotePreview text={draft.title}/></span>
        </div>
        {!focus && !collapsed && citation}
        {review && (anchor?<LocalReview editor={editor} anchor={anchor} visible={synthesis.reviewing}>{review}</LocalReview>:review)}
        <div className="document-body" hidden={source!==null || replacing}
          onPasteCapture={e=>{
            if (locked || picking) return
            const files=e.clipboardData.files
            if (files.length) {
              e.preventDefault();e.stopPropagation()
              void addImages(files)
              return
            }
            const text=e.clipboardData.getData('text/plain')
            if (!text.includes('|') || !text.includes('-') || editor.isActive('codeBlock')) return
            const parsed=parseMarkdown(editor,text)
            if (parsed.content?.some(node=>node.type==='table')) {
              e.preventDefault();e.stopPropagation()
              editor.commands.insertContent(parsed.content)
            }
          }}
          onDragOverCapture={e=>{if(e.dataTransfer.types.includes('Files')) e.preventDefault()}}
          onDropCapture={e=>{
            if(!e.dataTransfer.files.length || locked || picking) return
            e.preventDefault();e.stopPropagation()
            const pos=editor.view.posAtCoords({left:e.clientX,top:e.clientY})?.pos
            void addImages(e.dataTransfer.files,pos)
          }}>
          <EditorContent editor={editor}/>
          <SectionButtons editor={editor} collapsed={collapsed} folds={folds} fold={fold}
            canAdd={current && !view && !locked && !picking && synthesis.canCompare}
            onSources={locked || picking || collapsed || stale ? undefined : pos=>{
              writer.interrupt()
              const block=editor.state.doc.nodeAt(pos)
              const trace=block?.attrs.trace
              const refs=trace?draft.materials?.[trace.key]:undefined
              const manage=()=>setView({mode:'sources',pos})
              if(!trace || !refs?.length || !trace.chosen.length){manage();return}
              inspect({id,pos,refs:refs.filter((_,i)=>trace.chosen.includes(i)),review:trace.original!==block?.textContent,manage})
            }}/>
          {writer.progress}
        </div>
        {source!==null && !replacing && <textarea ref={sourceField} autoFocus readOnly={locked} className="md-source" aria-label="Markdown 正文" value={source} spellCheck={false}
          onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();void addImages(e.clipboardData.files)}}}
          onChange={e=>changeSource(e.target.value)}/>}
      </article>
      {!focus && <footer><span>{size} 字</span><span>{failed ? '暂存失败，请导出' : ''}</span></footer>}
    </main>
    {!focus && source===null && !stale && !collapsed && !replacing && writer.dock}
    {current && view?.mode==='sources' && <ParagraphSources editor={editor} id={id} pos={view.pos}
      materials={draft.materials} follow={followSource} close={close}
      save={materials=>setDraft(d=>({...d,materials:{...d.materials,...materials}}))}/>}
    {current && createPortal(<>
    {view?.mode === 'history' && <Overlay name="版本历史" close={close}>
      <History versions={versions} changed={changed} restore={restore}/>
      <ArchivedAnswers rows={branches.rows} legacy={legacy} remove={removeBranch}/>
    </Overlay>}
    {assisting && !locked && <Assistant reviewing={!!synthesis.task} converge={(instruction,turn,quote)=>{
      const {text,from,to,snapshot}=view.scope
      if (editor.state.doc!==snapshot) return
      void synthesis.start({intent:{kind:'local',id,anchor:{text,from,to,branch:branch?.id,turn},quote},
        instruction,query:currentQuery(snapshot,draft.title,draft.directions??[],view.scope)})
    }} fork={(request,background)=>{if (!background) close();currentFork.current(request,background)}} directions={draft.directions ?? []} editor={editor} title={draft.title} close={close}
      scope={view.scope} branch={branch} apply={apply} tasks={branches} remove={removeBranch}/>}
    {message && <div className="toast" role="status">{message}</div>}
    </>,document.body)}
  </>
}

const root = createRoot(document.getElementById('root')!)
root.render(<UpdateCenter><Topics>{workspace=><Board key={workspace.id} root={workspace} render={props=><NodeEditor {...props}/>}/>}</Topics></UpdateCenter>)
