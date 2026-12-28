import {notebook,notebookInput} from './notebook.mjs'
import {homeStore} from './home-store.mjs'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

const id = z.uuid()
const text = z.string().max(32000).refine(s => !!s.trim() && !s.includes('\r'), '使用非空文本与 LF 换行')
const access = { workspace: id, key: id }
const target = { node: z.enum(['question', 'answer']), revision: z.int().nonnegative() }
const cardId = z.union([target.node,id])
const position = z.object({x:z.number().min(0).max(100000),y:z.number().min(0).max(100000)})
export const schemas = {
  notebook:{...access,...notebookInput},
  open_home:{},
  get_home:{token:id,rendered:z.enum(['home','handoff','workspace']).optional()},
  home_action:{token:id,action:z.enum(['start','cancel','resume','back','demo','blank']),prompt:text.optional(),id:id.optional(),request:id.optional()},
  fail_draft:{request:id,reason:z.enum(['missing_input','generation_failed','too_long'])},
  submit_draft:{request:id,title:z.string().trim().min(1).max(160),answer:text},
  open_workspace: { title: z.string().min(1).max(160), question: text, answer: text },
  get_workspace: { ...access, rendered:z.array(z.enum(['tiptap','katex','code','heading','canvas','edges','branch','controls','child'])).max(9).optional() },
  save_document: { ...access, ...target, card:id.optional(), body: text },
  begin_branch: { ...access, ...target, card:id.optional(), start: z.int().nonnegative(), quote: text, prompt: text, sources:z.array(cardId).max(100).optional(), manual:z.boolean().optional(), createNode:z.boolean().optional() },
  record_decision: { ...access, revision:target.revision, logSize:z.int().nonnegative(), nodes:z.array(cardId).min(1).max(101),
    decision:id.optional(), withdraw:z.boolean().optional(), value:text.optional(), reason:text.optional() },
  fork_node: { ...access, request:id },
  archive_branch: { ...access, request:id, revision:target.revision, restore:z.boolean() },
  reset_positions: { ...access },
  layout_node: { ...access, card:cardId, collapsed:z.boolean().optional(), width:z.int().min(280).max(800).optional(), position:position.nullable().optional() },
  stage_proposal: { workspace: id, ...target, request: id, reply: text, replacement: text, linkedAnswer: text.optional() },
  decide_proposal: { ...access, ...target, request: id, accept: z.boolean(), edited:text.optional(), title:z.string().trim().min(1).max(120).optional(), cancel:z.boolean().optional() }
}

export function createStore(file, user, project) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA busy_timeout = 5000')
  db.exec('CREATE TABLE IF NOT EXISTS boards (scope TEXT, id TEXT, data TEXT, PRIMARY KEY(scope,id))')
  const scope = JSON.stringify([user, project])
  const notes=notebook(db,scope,file)
  const read = db.prepare('SELECT data FROM boards WHERE scope=? AND id=?')
  const write = db.prepare('INSERT OR REPLACE INTO boards VALUES(?,?,?)')
  const home=homeStore(db,scope,args=>create(args),id=>JSON.parse(read.get(scope,id).data))
  function create(args) {
    const board={...args,workspace:randomUUID(),key:randomUUID(),revision:0,branches:[]}
    write.run(scope,board.workspace,JSON.stringify(board))
    return board
  }
  function run(name, input, resume) {
    const a = z.object(schemas[name]).parse(input)
    if(name==='get_home') return home(name,{...a,action:'read'})
    if (name==='open_workspace') return create(a)
    if (['open_home','home_action','submit_draft','fail_draft'].includes(name)) return home(name,a)
    const board = JSON.parse(read.get(scope, a.workspace)?.data ?? 'null')
    const stage = name === 'stage_proposal'
    if (!board || (!stage && a.key !== board.key)) throw Error('工作区不可用')
    if(name==='notebook')return notes.run(board,a)
    if (name === 'get_workspace') return board
    if(name==='record_decision'){
      const log=board.decisions ??= []
      if(board.revision!==a.revision || log.length!==a.logSize)throw Error('文稿或决策已变化，请刷新后核对')
      const prior=log.findLast(entry=>entry.id===a.decision)
      if((a.decision && prior?.status!=='active') || (a.withdraw && !prior))throw Error('决策已变化')
      if(a.withdraw){
        log.push({...prior,status:'withdrawn',timestamp:Date.now(),revision:prior.revision+1})
      }else{
        if(!a.value?.trim() || !a.reason?.trim())throw Error('请填写决定和理由')
        if(new Set(a.nodes).size!==a.nodes.length)throw Error('来源重复')
        const sources=a.nodes.map(node=>{
          const label=node==='question'?'原题':node==='answer'?'解答':board.cards?.[node]?.title
          if(!label)throw Error('来源已移除，请刷新')
          return {node,label,revision:board.revision}
        })
        log.push({id:prior?.id??randomUUID(),documentId:board.workspace,node:prior?.node??a.nodes[0],sources:prior?.sources??sources,
          scope:prior?.scope??(sources.length>1?'global':'node'),status:'active',value:a.value.trim(),reason:a.reason.trim(),
          timestamp:Date.now(),revision:(prior?.revision??0)+1})
      }
      write.run(scope,board.workspace,JSON.stringify(board))
      return board
    }
    const branch = board.branches.find(b => b.request === a.request)
    // Layout has no authority over manuscript text or review versions.
    function materialize() {
      if (!branch?.reply || branch.linkedTo || branch.sources) throw Error('该分支没有可展开的回答')
      if (branch.card && !board.cards?.[branch.card]) throw Error('请先恢复上级分支')
      if (board.trash?.[a.request]) throw Error('请从历史恢复分支')
      board.cards ??= {}
      board.cards[a.request] ??= {parent:branch.card || branch.node,body:branch.reply,title:branch.prompt.slice(0,80)}
    }
    if (name === 'fork_node') {
      materialize()
      write.run(scope,board.workspace,JSON.stringify(board))
      return board
    }
    if (name === 'archive_branch') {
      if (board.revision !== a.revision) throw Error('版本已变化，请刷新')
      board.trash ??= {}
      const from = a.restore ? board.trash : board.cards
      const to = a.restore ? board.cards : board.trash
      const item = from?.[a.request]
      if (!item || !branch) throw Error('分支已变化，请刷新')
      if (a.restore && (item.group !== a.request || board.trash[item.parent])) throw Error('请先恢复上级分支')
      const affected = new Set([a.request])
      // Cards are inserted parent first, including when a subtree is restored.
      for (const [key,c] of Object.entries(from)) {
        if (a.restore ? c.group===a.request : affected.has(c.parent)) affected.add(key)
      }
      for (const key of affected) {
        const c=from[key]
        if (a.restore) delete c.group
        else c.group=a.request
        to[key]=c
        delete from[key]
      }
      if (!a.restore) for (const b of board.branches) {
        if ((affected.has(b.request) || affected.has(b.linkedTo) || affected.has(b.card) || b.sources?.some(id=>affected.has(id))) &&
            ['waiting','review'].includes(b.status)) b.status='stale'
      }
      write.run(scope,board.workspace,JSON.stringify(board))
      return board
    }
    if (name === 'reset_positions') {
      for (const prefs of Object.values(board.layout || {})) delete prefs.position
      write.run(scope,board.workspace,JSON.stringify(board))
      return board
    }
    if (name === 'layout_node') {
      if (!['question','answer'].includes(a.card) && !board.cards?.[a.card]) throw Error('节点不存在')
      board.layout ??= {}
      const prefs = board.layout[a.card] ??= {}
      for (const prop of ['collapsed','width','position']) if (a[prop] !== undefined) prefs[prop] = a[prop]
      write.run(scope,board.workspace,JSON.stringify(board))
      return board
    }
    const card = branch?.card ?? a.card
    if (card && (a.node !== 'answer' || !board.cards?.[card])) throw Error('节点不存在')
    const current = card ? board.cards[card].body : board[a.node]
    if (name === 'decide_proposal' || stage) {
      if (!branch || branch.node !== a.node || branch.revision !== a.revision) throw Error('分支不匹配')
      if (!stage && a.cancel) {
        if (!branch.sources || a.accept || a.edited || !['waiting','review'].includes(branch.status))
          throw Error('请求已结束，请刷新')
        branch.status='stale'
        write.run(scope,board.workspace,JSON.stringify(board))
        return board
      }
      if (!stage && a.edited && (!a.accept || !branch.sources)) throw Error('仅可编辑收束结果')
      if (!stage && branch.status === (a.accept ? 'accepted' : 'rejected')) return board
      if (branch.status !== (stage ? 'waiting' : 'review')) throw Error('提案已处理或过期')
    }
    const matches = b => current.slice(b.start, b.start + b.quote.length) === b.quote
    if (a.revision !== board.revision || (branch && !matches(branch))) throw Error('版本或原文已变化，请刷新')
    function replace(body) {
      if(current!==body)notes.snapshot(board,card || a.node,current)
      if (card) board.cards[card].body = text.parse(body)
      else board[a.node] = text.parse(body)
      // Preserve exact offsets for unaffected anchors. Never guess among duplicates.
      for (const b of board.branches) {
        if (b.createNode || b.node !== a.node || b.card !== card || b.linkedTo || b.detached) continue
        if (b === branch) {
          b.anchor = {start:b.start,quote:b.replacement}
          continue
        }
        const {start,quote} = b.anchor || b
        const end = start+quote.length
        if (current.slice(0,end) === body.slice(0,end)) continue
        const shifted = body.length - current.length + start
        if (shifted >= 0 && current.slice(start) === body.slice(shifted)) b.anchor = {start:shifted,quote}
        else b.detached = true
      }
      board.revision++
      for (const b of board.branches) {
        if (['waiting','review'].includes(b.status)) b.status = 'stale'
      }
    }
    if (name === 'save_document') replace(a.body)
    if (name === 'begin_branch') {
      if (!matches(a)) throw Error('请重新划选正文')
      if(a.manual && board.branches.some(b=>['waiting','review'].includes(b.status)))throw Error('请先处理当前提案')
      if ((a.createNode && !a.sources?.length) || (a.manual && !a.sources) ||
          (a.sources && !a.sources.length && !a.manual)) throw Error('请核对收束来源')
      if (a.sources) {
        const unique=new Set(a.sources)
        if (unique.size!==a.sources.length || unique.has(card || a.node) || a.start || a.quote!==current)
          throw Error('请重新选择收束目标和来源')
        let size=current.length
        for (const id of unique) {
          const body=id==='answer' || id==='question' ? board[id] : board.cards?.[id]?.body
          if (!body) throw Error('来源节点已移除，请刷新')
          size+=body.length
        }
        if (!a.manual && size>32000) throw Error('收束内容过长，请减少来源节点')
      }
      for (const b of board.branches) {
        if (['waiting','review'].includes(b.status)) b.status = 'stale'
      }
      const { node, revision, start, quote, prompt } = a
      board.branches.push({ node, revision, start, quote, prompt, ...(a.sources ? {sources:a.sources} : {}), ...(card ? {card} : {}), request: randomUUID(),
        ...(a.createNode?{createNode:true}:{}),
        ...(a.manual?{manual:true,status:'review',replacement:a.createNode?'':quote}:{status:'waiting'}) })
    }
    if (stage) {
      Object.assign(branch, { reply: a.reply, replacement: a.replacement, status: 'review' })
      if (!branch.sources) materialize()
      if (!branch.createNode && a.node === 'question' && a.replacement !== branch.quote && a.linkedAnswer && a.linkedAnswer !== board.answer) {
        branch.linkedAnswer = a.linkedAnswer
      }
    }
    if (name === 'decide_proposal') {
      if (a.edited && branch.replacement!==a.edited) {
        branch.generated=branch.replacement
        branch.replacement=a.edited
        delete branch.linkedAnswer
      }
      branch.status = a.accept ? 'accepted' : 'rejected'
      if (a.accept && branch.createNode) {
        const parent=card || a.node
        board.cards ??= {}
        board.cards[branch.request]={parent,title:a.title || '画布整理',body:text.parse(branch.replacement),
          sources:[parent,...branch.sources],sourceRevision:board.revision}
        board.revision++
      } else if (a.accept && branch.quote !== branch.replacement) {
        replace(current.slice(0, branch.start) + branch.replacement + current.slice(branch.start + branch.quote.length))
        // Bind the second review to the new question version in the same transaction.
        if (a.node === 'question' && branch.linkedAnswer) {
          board.branches.push({
            node:'answer', revision:board.revision, request:randomUUID(), linkedTo:branch.request,
            start:0, quote:board.answer, prompt:'根据修改后的题目更新解答',
            replacement:branch.linkedAnswer, status:'review'
          })
          delete branch.linkedAnswer
        }
      }
    }
    write.run(scope, board.workspace, JSON.stringify(board))
    return stage && !resume ? { staged: true } : board
  }
  // Codex may start several stdio processes against the same local database.
  // Serialize the revision check and write, including decisions on old branches.
  function execute(name, input, {resume = false} = {}) {
    if (name === 'get_workspace' || name==='get_home') return run(name, input)
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = run(name, input, resume)
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return { run:execute, close: () => db.close() }
}
