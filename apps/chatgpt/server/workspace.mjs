import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

const id = z.uuid()
const text = z.string().max(32000).refine(s => !!s.trim() && !s.includes('\r'), '使用非空文本与 LF 换行')
const access = { workspace: id, key: id }
const target = { node: z.enum(['question', 'answer']), revision: z.int().nonnegative() }
export const schemas = {
  open_workspace: { title: z.string().min(1).max(160), question: text, answer: text },
  get_workspace: { ...access, rendered:z.array(z.enum(['tiptap','katex','code','heading'])).max(4).optional() },
  save_document: { ...access, ...target, body: text },
  begin_branch: { ...access, ...target, start: z.int().nonnegative(), quote: text, prompt: text },
  stage_proposal: { workspace: id, ...target, request: id, reply: text, replacement: text, linkedAnswer: text.optional() },
  decide_proposal: { ...access, ...target, request: id, accept: z.boolean() }
}

export function createStore(file, user, project) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA busy_timeout = 5000')
  db.exec('CREATE TABLE IF NOT EXISTS boards (scope TEXT, id TEXT, data TEXT, PRIMARY KEY(scope,id))')
  const scope = JSON.stringify([user, project])
  const read = db.prepare('SELECT data FROM boards WHERE scope=? AND id=?')
  const write = db.prepare('INSERT OR REPLACE INTO boards VALUES(?,?,?)')
  function run(name, input) {
    const a = z.object(schemas[name]).parse(input)
    if (name === 'open_workspace') {
      const board = { ...a, workspace: randomUUID(), key: randomUUID(), revision: 0, branches: [] }
      write.run(scope, board.workspace, JSON.stringify(board))
      return board
    }
    const board = JSON.parse(read.get(scope, a.workspace)?.data ?? 'null')
    const stage = name === 'stage_proposal'
    if (!board || (!stage && a.key !== board.key)) throw Error('工作区不可用')
    if (name === 'get_workspace') return board
    const branch = board.branches.find(b => b.request === a.request)
    const current = board[a.node]
    if (name === 'decide_proposal' || stage) {
      if (!branch || branch.node !== a.node || branch.revision !== a.revision) throw Error('分支不匹配')
      if (!stage && branch.status === (a.accept ? 'accepted' : 'rejected')) return board
      if (branch.status !== (stage ? 'waiting' : 'review')) throw Error('提案已处理或过期')
    }
    const matches = b => current.slice(b.start, b.start + b.quote.length) === b.quote
    if (a.revision !== board.revision || (branch && !matches(branch))) throw Error('版本或原文已变化，请刷新')
    function replace(body) {
      board[a.node] = text.parse(body)
      board.revision++
      for (const b of board.branches) {
        if (['waiting','review'].includes(b.status)) b.status = 'stale'
      }
    }
    if (name === 'save_document') replace(a.body)
    if (name === 'begin_branch') {
      if (!matches(a)) throw Error('请重新划选正文')
      for (const b of board.branches) {
        if (['waiting','review'].includes(b.status)) b.status = 'stale'
      }
      const { node, revision, start, quote, prompt } = a
      board.branches.push({ node, revision, start, quote, prompt, request: randomUUID(), status: 'waiting' })
    }
    if (stage) {
      Object.assign(branch, { reply: a.reply, replacement: a.replacement, status: 'review' })
      if (a.node === 'question' && a.replacement !== branch.quote && a.linkedAnswer && a.linkedAnswer !== board.answer) {
        branch.linkedAnswer = a.linkedAnswer
      }
    }
    if (name === 'decide_proposal') {
      branch.status = a.accept ? 'accepted' : 'rejected'
      if (a.accept && branch.quote !== branch.replacement) {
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
    return stage ? { staged: true } : board
  }
  // Codex may start several stdio processes against the same local database.
  // Serialize the revision check and write, including decisions on old branches.
  function execute(name, input) {
    if (name === 'get_workspace') return run(name, input)
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = run(name, input)
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return { run:execute, close: () => db.close() }
}
