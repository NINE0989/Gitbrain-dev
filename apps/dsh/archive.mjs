// Same format on both sides. Never accept database names or Storage keys over
// the wire. Restore reconstructs those names from freshly allocated node IDs.
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)
const text = value => typeof value === 'string'
const integer = value => Number.isSafeInteger(value) && value >= 0
const strings = values => Array.isArray(values) && values.every(text)
const sizeLimit = 8 * 1024 * 1024
function check(ok) {
  if (!ok) throw Error('画布数据不完整或格式不兼容。')
}
function keys(row, fields) {
  check(row && typeof row === 'object' && !Array.isArray(row))
  const allowed = fields.split(' ')
  check(Object.keys(row).every(field => allowed.includes(field)))
}
function optional(row, fields, valid) {
  for (const field of fields.split(' ')) if (row[field] !== undefined) check(valid(row[field]))
}

export function validateLayout(root, cards) {
  check((uuid(root) || root === 'demo') && cards.length > 0 && cards.length <= 128)
  const ids = new Set()
  for (const card of cards) {
    keys(card, 'id x y order width stack resting deleted deletedTitle collapsed folds parent quote branch turn title')
    check(!ids.has(card.id) && (ids.size ? uuid(card.id) && ids.has(card.parent) : card.id === root && !card.parent))
    check(Number.isFinite(card.x) && Number.isFinite(card.y) && Math.max(Math.abs(card.x), Math.abs(card.y)) < 1e6)
    optional(card, 'order turn', integer)
    optional(card, 'width', Number.isFinite)
    optional(card, 'title deletedTitle quote', text)
    optional(card, 'stack resting deleted collapsed', x => typeof x === 'boolean')
    optional(card, 'folds', strings)
    optional(card, 'branch', x => x === '' || uuid(x))
    ids.add(card.id)
  }
  return ids
}

// Matches the editor's Provenance extension. References are scoped to one
// manuscript, not the latest version or another node with the same key.
const traceBlocks = new Set(['paragraph','heading','blockquote','bulletList','orderedList','codeBlock','table'])
function checkTrace(trace, materials) {
  if (trace === null) return
  keys(trace, 'key original chosen')
  check(uuid(trace.key) && text(trace.original) && materials && Object.hasOwn(materials,trace.key))
  const {chosen} = trace
  const refs = materials[trace.key]
  check(Array.isArray(chosen) && chosen.length <= refs.length &&
    chosen.every(index => integer(index) && index < refs.length) && new Set(chosen).size === chosen.length)
}

// Accept the text editor's StarterKit and TableKit nodes. Images refer to
// non-portable local blobs and must not be accepted as complete backups.
// The panel also checks nesting against the editor's actual ProseMirror schema.
function body(node, materials, depth = 0) {
  keys(node, 'type content attrs text marks')
  check(depth < 64 && (depth ? ['text','paragraph','heading','blockquote','bulletList','orderedList',
    'listItem','codeBlock','hardBreak','horizontalRule','table','tableRow','tableHeader','tableCell']
    .includes(node.type) : node.type === 'doc'))
  check(node.type === 'text' ? text(node.text) && node.text.length : node.text === undefined)
  if (node.type === 'tableHeader' || node.type === 'tableCell') {
    const attrs = node.attrs ?? {}
    keys(attrs, 'colspan rowspan colwidth align')
    optional(attrs, 'colspan rowspan', n => integer(n) && n > 0 && n <= 1000)
    optional(attrs, 'align', x => x === null || ['left','right','center'].includes(x))
    optional(attrs, 'colwidth', widths => widths === null ||
      Array.isArray(widths) && widths.length <= (attrs.colspan ?? 1) && widths.every(w => integer(w) && w <= 100000))
  } else if (node.attrs) {
    keys(node.attrs, 'level language start type trace')
    if (node.attrs.trace !== undefined) {
      check(traceBlocks.has(node.type))
      checkTrace(node.attrs.trace, materials)
    }
    optional(node.attrs, 'level', n => integer(n) && n >= 1 && n <= 6)
    optional(node.attrs, 'start', Number.isSafeInteger)
    optional(node.attrs, 'type language', x => x === null || text(x))
  }
  if (node.marks !== undefined) {
    check(Array.isArray(node.marks))
    for (const mark of node.marks) {
      keys(mark, 'type attrs')
      check(['link','bold','strike','italic','code'].includes(mark.type))
      if (mark.type === 'link') {
        keys(mark.attrs, 'href target rel class title')
        check(text(mark.attrs.href))
        optional(mark.attrs, 'target rel class title', x => x === null || text(x))
        check(['https:','http:','mailto:','tel:'].includes(new URL(mark.attrs.href,'https://localhost/').protocol))
      }
    }
  }
  if (node.content !== undefined) {
    check(Array.isArray(node.content))
    for (const child of node.content) body(child, materials, depth + 1)
  }
}
function manuscript(row, ids) {
  check(text(row.title))
  const {materials} = row
  if (materials !== undefined) {
    check(materials && typeof materials === 'object' && !Array.isArray(materials))
    for (const [key,refs] of Object.entries(materials)) {
      check(uuid(key) && Array.isArray(refs) && refs.length > 0)
      for (const ref of refs) source(ref, ids, false)
    }
  }
  body(row.body, materials)
  optional(row, 'directions', strings)
  optional(row, 'source', text)
}
function source(ref, ids, evidence) {
  keys(ref, evidence ? 'label text inserted node branch' : 'node revision label text branch')
  check(text(ref.label) && text(ref.text))
  if (evidence) check(text(ref.inserted) && (ref.node === undefined || ids.has(ref.node)))
  else check(ids.has(ref.node) && integer(ref.revision))
  optional(ref, 'branch', uuid)
}
function evidence(rows, ids) {
  check(Array.isArray(rows))
  for (const row of rows) source(row, ids, true)
}
export function validateSnapshot(snapshot) {
  keys(snapshot, 'format root nodes decisions points')
  const {format,root,nodes,decisions} = snapshot
  check(format === 1 && Array.isArray(nodes) && Array.isArray(decisions))
  const ids = validateLayout(root, nodes.map(n => n.card))
  if (snapshot.points !== undefined) {
    const seen = new Set()
    check(Array.isArray(snapshot.points) && snapshot.points.length <= 5000)
    for (const link of snapshot.points) {
      keys(link,'id from to via verdict')
      check(uuid(link.id) && !seen.has(link.id))
      seen.add(link.id)
      check(['引用','共同词','语义相近','手动','模型判断'].includes(link.via))
      for (const p of [link.from,link.to]) {
        keys(p,'topic node quote before after')
        check(p.topic === root && ids.has(p.node) && text(p.quote) && p.quote.length > 0 && p.quote.length <= 500)
        check(text(p.before) && p.before.length <= 32 && text(p.after) && p.after.length <= 32)
      }
      if (link.verdict !== undefined) {
        keys(link.verdict,'relation reason')
        const {relation,reason} = link.verdict
        check(['相互补充','前置知识','概念解释','实际应用','举例说明','反例','条件差异','观点冲突','无关'].includes(relation))
        check(text(reason) && reason.trim() && reason.length <= 200)
      }
    }
  }
  for (const node of nodes) {
    keys(node, 'card versions branches draft')
    const {card,versions,branches,draft} = node
    check(Array.isArray(versions) && versions.length && Array.isArray(branches))
    for (const [i,v] of versions.entries()) {
      keys(v, 'id number text revision timestamp restoredFrom content evidence')
      check(v.id === (card.id === 'demo' ? 'demo' : 'gitbrain-topic-' + card.id))
      check(v.number === i + 1 && v.revision === String(i + 1) && text(v.text))
      optional(v, 'timestamp restoredFrom', integer)
      if (v.content !== undefined) {
        keys(v.content, 'title body directions source materials')
        manuscript(v.content, ids)
      }
      if (v.evidence !== undefined) evidence(v.evidence, ids)
    }
    if (draft !== undefined) {
      keys(draft, 'title body directions source materials base restoredFrom evidence')
      check(draft.base === versions.length)
      optional(draft, 'restoredFrom', integer)
      manuscript(draft, ids)
      evidence(draft.evidence, ids)
    }
    const branchIds = new Set()
    for (const branch of branches) {
      keys(branch, 'id text from to before after turns updated detached merged mark')
      if (branch.mark !== undefined) {
        keys(branch.mark,'tone style')
        check(['rose','yellow','mint','blue','violet'].includes(branch.mark.tone))
        check(['fill','underline','wave'].includes(branch.mark.style))
      }
      check(uuid(branch.id) && !branchIds.has(branch.id) && text(branch.text) && branch.text.length)
      branchIds.add(branch.id)
      check(integer(branch.updated) && integer(branch.from) && integer(branch.to) && branch.from < branch.to)
      check(text(branch.before) && text(branch.after) && Array.isArray(branch.turns) && branch.turns.length)
      optional(branch, 'detached merged', x => typeof x === 'boolean')
      for (const turn of branch.turns) {
        keys(turn, 'question answer quote')
        check(text(turn.question) && text(turn.answer))
        optional(turn, 'quote', text)
      }
    }
  }
  const revisions = new Map()
  for (const entry of decisions) {
    keys(entry, 'id documentId node scope quote status reason sources value revision timestamp')
    check(entry.documentId === root && ids.has(entry.node) && uuid(entry.id))
    check(['local','node','global'].includes(entry.scope) && ['active','withdrawn'].includes(entry.status))
    check(text(entry.value) && text(entry.reason) && integer(entry.timestamp) && Array.isArray(entry.sources))
    optional(entry, 'quote', text)
    const previous = revisions.get(entry.id)
    check(entry.revision === (previous?.revision ?? 0) + 1 && previous?.status !== 'withdrawn')
    revisions.set(entry.id, entry)
    for (const ref of entry.sources) source(ref, ids, false)
  }
  return snapshot
}

function parse(record) {
  keys(record, 'id created snapshot workspace')
  // Retain unassigned legacy records without exposing them to any project.
  optional(record, 'workspace', uuid)
  check(uuid(record.id) && integer(record.created))
  validateSnapshot(record.snapshot)
  return record
}
function describe({id,created,snapshot:{nodes}}) {
  const root = nodes[0]
  const title = root.draft?.title ?? root.versions.at(-1).content?.title ?? 'GitBrain 产品方案'
  return {id,created,title:title.trim().slice(0,100) || '未命名文稿',count:nodes.length}
}
const json = (body,status=200) => Response.json(body,{status,headers:{'cache-control':'no-store'}})

export async function registerArchive(ctx,route) {
  // Opening is lazy. An unavailable store must not break the editor or chat.
  let pending
  function open() {
    return pending ??= ctx.storageDomain.open({
      name:'gitbrain', version:1, layout:'per-record', tables:{snapshots:{valueSchema:{parse}}}
    }).catch(error => { pending = undefined; throw error })
  }
  ctx.effect(() => async () => { if (pending) await (await pending).close() }, 'GitBrain snapshots')
  route('archive','POST',async request => {
    if (request.headers.get('x-gitbrain') !== 'panel' || request.headers.get('content-type') !== 'application/json')
      return json({error:'请从 GitBrain 面板重试。'},403)
    const workspace = request.headers.get('x-gitbrain-workspace')
    if (!uuid(workspace) || !ctx.workspaceRegistry.get(workspace))
      return json({error:'请在当前 dsh 工作区重新打开 GitBrain。'},403)
    let data
    try {
      const raw = await request.arrayBuffer()
      if (raw.byteLength > sizeLimit) return json({error:'单份备份不能超过 8 MiB。'},413)
      data = JSON.parse(new TextDecoder().decode(raw))
      if (data.action === 'save') validateSnapshot(data.snapshot)
      else if (data.action !== 'list') check(['restore','delete'].includes(data.action) && uuid(data.id))
    } catch {return json({error:'画布数据不完整或格式不兼容。'},400)}

    try {
      const table = (await open()).table('snapshots')
      if (data.action === 'save') {
        const record = {id:crypto.randomUUID(),created:Date.now(),workspace,snapshot:data.snapshot}
        if (table.size >= 64) return json({error:'已达 64 份上限，请先清理不需要的备份。'},409)
        await table.put(record.id,record)
        return json(describe(record))
      }
      if (data.action === 'list')
        return json([...table.entries()].filter(([,row])=>row.workspace===workspace)
          .map(([,row])=>describe(row)).sort((a,b)=>b.created-a.created))
      const row = table.get(data.id)
      if (!row || row.id !== data.id || row.workspace !== workspace) return json({error:'备份不存在，请刷新列表。'},404)
      if (data.action === 'delete') return json({deleted:await table.delete(data.id)})
      return json(row.snapshot)
    } catch {return json({error:'无法访问 dsh 存储，请检查磁盘空间或重启后重试。'},503)}
  })
}
