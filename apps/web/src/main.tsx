import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { propose, select, type Material, type Target } from '@gitbrain/core'
import { localDocument, type Version } from './store.ts'
import './style.css'

const title = 'GitBrain 产品方案'
const seed = [
  '用户需求\n整理一份项目文档时，作者常常会同时探索几种方案。在选定方向后，作者需要把决定写回原稿，并保留作出选择的理由。',
  '首期产品形态\n第一版将以独立 Web 应用上线，提供分支探索与文稿编辑功能。',
  '验收标准\n作者可以从不同讨论中选取材料，逐段审阅修改建议。交付时只导出正式文稿，保留本地版本历史。'
].join('\n\n')
const materials: Material[] = [
  { id: 'web', label: '独立应用', text: '首期用 Web 应用验证从分支探索到审阅写入的完整流程。' },
  { id: 'plugin', label: '插件接入', text: '同步提供 Obsidian 插件原型，验证选区修改能否复用。' }
]
const doc = localDocument(seed)

function App() {
  const [versions, setVersions] = useState<Version[]>([])
  const [target, setTarget] = useState<Target>()
  const [sources, setSources] = useState<Material[]>([])
  const [draft, setDraft] = useState('')
  const [history, setHistory] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = versions[0]

  function edit(value: Target) {
    setTarget(value)
    setDraft(value.original)
    setSources([])
    setHistory(false)
    setError('')
  }
  useEffect(() => {
    doc.history().then(rows => {
      setVersions(rows)
      const first = rows[0]
      if (first?.number === 1) {
        const start = seed.indexOf('第一版')
        edit(select(first, start, seed.indexOf('\n', start)))
      }
    }).catch(e => setError(String(e)))
  }, [])

  async function commit() {
    if (!target || busy) return
    setBusy(true)
    try {
      await doc.commit(propose(target, draft, sources))
      setTarget(undefined)
      setHistory(true)
      setVersions(await doc.history())
    } catch (e) {
      setError(String(e))
      setVersions(await doc.history().catch(() => versions))
    } finally { setBusy(false) }
  }

  if (!current) return <p role="status">{error || '正在打开文稿…'}</p>
  const stale = target && target.base.revision !== current.revision
  return <>
    <header>
      <strong><svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="white" strokeWidth="2">
        <rect width="32" height="32" rx="9" fill="#5549cc" stroke="none"/>
        <path d="M11 10v12m0-3c0-6 10-2 10-9"/>
        <circle cx="11" cy="8" r="2"/><circle cx="11" cy="24" r="2"/><circle cx="21" cy="8" r="2"/>
      </svg>GitBrain</strong>
      <span>本地工作区</span>
      <a download={title + '.md'} href={'data:text/markdown;charset=utf-8,' +
        encodeURIComponent('# ' + title + '\n\n' + current.text)}>导出 Markdown ↓</a>
    </header>
    <main>
      <article>
        <div className="eyebrow">产品文档　 /　 正式稿　 <b>v{current.revision}</b></div>
        <h1>{title}</h1>
        <p>选中正文中的文字，或点击段落开始改稿。</p>
        {current.text.split('\n\n').map((part, index, all) => {
          const offset = all.slice(0, index).reduce((n, s) => n + s.length + 2, 0)
          const split = part.indexOf('\n')
          const start = offset + split + 1
          const value = part.slice(split + 1)
          const active = target && !stale && target.from >= Array.from(current.text.slice(0, start)).length &&
            target.to <= Array.from(current.text.slice(0, start + value.length)).length
          return <section key={index} className={active ? 'active' : ''}>
            <h2><small>{String(index + 1).padStart(2, '0')}</small>{part.slice(0, split)}</h2>
            <div className="body" tabIndex={0} role="button" aria-label={'修改第' + (index + 1) + '段'}
              onKeyDown={e => { if (!busy && e.key === 'Enter') edit(select(current, start, start + value.length)) }}
              onClick={e => {
                if (busy) return
                const range = window.getSelection()
                if (!range || range.isCollapsed) return edit(select(current, start, start + value.length))
                if (range.anchorNode !== e.currentTarget.firstChild || range.focusNode !== range.anchorNode) {
                  return setError('请在同一段正文内选取文字。')
                }
                const { anchorOffset: a, focusOffset: b } = range
                try { edit(select(current, start + Math.min(a,b), start + Math.max(a,b))) }
                catch (err) { setError(String(err)) }
              }}>{value}</div>
          </section>
        })}
      </article>
      <aside>
        <nav>
          <button aria-pressed={!history} onClick={() => setHistory(false)}>局部改稿</button>
          <button aria-pressed={history} onClick={() => setHistory(true)}>版本历史 · {versions.length}</button>
        </nav>
        {error && <p role="alert">{error}</p>}
        {history ? versions.map(v => <details key={v.number} open={v === current}>
          <summary>v{v.number}　{v.change ? '已确认修改' : '初始文稿'}</summary>
          {v.change && <>
            <p>原文</p><del>{v.change.target.original}</del>
            <p>写入内容</p><ins>{v.change.replacement}</ins>
            <p>采用材料</p>
            {v.change.sources.length ? v.change.sources.map(m => <blockquote key={m.id}>{m.label} · {m.text}</blockquote>) : '手动改写'}
          </>}
          <details><summary>查看当时全文</summary><pre>{v.text}</pre></details>
        </details>) : !target ? <p>点击左侧段落，开始一次新修改。</p> : <>
          <h3>选取材料 <small>示例分支</small></h3>
          {materials.map(m => <label key={m.id}>
            <input type="checkbox" checked={sources.includes(m)} onChange={e =>
              setSources(e.target.checked ? [...sources, m] : sources.filter(s => s !== m))} />
            <span><strong>{m.label}</strong>{m.text}</span>
          </label>)}
          <h3>原文 <small>v{target.base.revision}</small></h3>
          <blockquote>{target.original}</blockquote>
          <h3>替换为<button className="link" disabled={!sources.length}
            onClick={() => setDraft(sources.map(m => m.text).join(''))}>用选材填入 ↓</button></h3>
          <textarea aria-label="替换为" rows={4} value={draft}
            onChange={e => setDraft(e.target.value.replace(/[\r\n]+/g, ' '))} />
          <p>本地手动编辑，未接入 AI。勾选的材料会随版本保存。</p>
          <footer>
            <button disabled={busy} onClick={() => {setTarget(undefined); setError('')}}>放弃</button>
            <button className="apply" disabled={busy || stale || !draft.trim() || draft === target.original}
              onClick={commit}>确认写入</button>
          </footer>
        </>}
      </aside>
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
