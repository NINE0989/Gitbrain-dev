import { App } from '@modelcontextprotocol/ext-apps'
import { manuscript } from './manuscript.js'
import { canvas } from './canvas.js'

const app = new App({ name: 'GitBrain', version: '0.1.0' }, {})
const $ = id => document.getElementById(id)
const local = document.documentElement.hasAttribute('data-local')
const askLabel = local ? '生成追问文本' : '发送追问'
async function localCall(name, args, options) {
  const response = await fetch('/document', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name,args}), signal:options?.signal
  })
  if (!response.ok) throw Error(await response.text())
  return response.json()
}
const nodes = []
const root = n => n==='question' || n==='answer'
const address = n => root(n)?{node:n}:{node:'answer',card:n}
const content = n => root(n)?board[n]:board.cards[n].body
const states = { waiting:'等待回复', review:'待审阅', accepted:'已采纳', rejected:'已拒绝', stale:'已过期' }
let board, selection, busy = false
const fields = {}
const dirty = () => nodes.filter(n => fields[n].read() !== content(n))
const status = text => $('status').textContent = text
const last = () => board.branches.at(-1)
const target = ({ node, revision, request }) => ({ node, revision, request })
const graph = canvas((card,patch)=>perform(async()=>{
  const next=await call('layout_node',{card,...patch})
  board.layout=next.layout
  graph.render(board.layout)
  status(dirty().length?'布局已保存，正文尚未保存':'布局已保存')
},true))

function forkButton(b) {
  const button=document.createElement('button')
  button.textContent=board.cards?.[b.request]?'定位节点':'展开为节点'
  button.onclick=()=>{
    if (board.cards?.[b.request]) return graph.focus(b.request)
    perform(async()=>{
      render(await call('fork_node',{request:b.request}))
      graph.focus(b.request)
      status('已展开独立节点，可继续编辑或划词追问')
    })
  }
  return button
}

async function call(name, args = {}, options) {
  if (local) return localCall(name,args,options)
  const { workspace, key } = board
  const result = await app.callServerTool({ name, arguments: { workspace, key, ...args } }, options)
  if (result.isError) throw Error(result.content[0].text)
  if (result._meta?.board?.workspace !== workspace) throw Error('工作区不匹配')
  return result._meta.board
}

// A background read must never lock the editor or outlive a foreground operation.
let watch
function stopWatching() {
  if (!watch) return
  clearTimeout(watch.timer)
  watch.controller.abort()
  watch = undefined
}
function watchReply() {
  stopWatching()
  const branch = last()
  if (branch?.status !== 'waiting' || dirty().length) return
  const session = { controller:new AbortController(), deadline:Date.now() + 90000 }
  watch = session
  const waiting = local ? '请将下方追问文本粘贴到原聊天，提案返回后将自动显示' : '等待 ChatGPT 回复，提案将自动显示'
  status(waiting)
  let delay = 1500
  function finish(message) {
    stopWatching()
    status(message)
  }
  async function poll() {
    if (watch !== session) return
    if (Date.now() >= session.deadline) return finish('自动刷新已暂停，可点「刷新」查看回复')
    try {
      const next = await call('get_workspace', {}, { timeout:10000, signal:session.controller.signal })
      if (watch !== session || busy || dirty().length) return
      const incoming = next.branches.at(-1)
      if (next.revision !== branch.revision || incoming?.request !== branch.request || incoming.node !== branch.node) {
        return finish('画布已在别处更新，请点「刷新」查看')
      }
      if (incoming.status !== 'waiting') {
        stopWatching()
        render(next)
        if (incoming.status === 'review') status('提案已返回，请审阅')
        return
      }
      status(waiting)
    } catch {
      if (watch !== session) return
      status('暂时无法刷新，正在重试')
    }
    delay = Math.min(delay * 2, 5000)
    session.timer = setTimeout(poll, delay)
  }
  session.timer = setTimeout(poll, delay)
}
window.addEventListener('pagehide', stopWatching)
window.addEventListener('pageshow', event => {
  if (event.persisted && board && !busy) watchReply()
})

function render(next) {
  board = next
  $('discard').hidden = true
  $('title').textContent = board.title
  $('version').textContent = 'v' + board.revision
  for (const [id,card] of Object.entries(board.cards || {})) {
    if (!fields[id]) addField(id,card.parent,card.title)
  }
  for (const n of nodes) {
    fields[n].load(content(n))
    fields[n].anchor(board.branches.filter(b=>board.cards?.[b.request] && (b.card || b.node)===n))
  }
  graph.render(board.layout)
  const b = last()
  const linked = !!b?.linkedTo || (b?.node === 'answer' && b.prompt === solvePrompt && b.start === 0 && b.quote === board.answer)
  $('regenerate').hidden = ['waiting','review'].includes(b?.status)
  $('review').classList.toggle('linked',linked)
  $('accept').textContent = linked ? '采用新解答' : '仅替换选区'
  $('reject').textContent = linked ? '保留原解答' : '拒绝'
  $('hint').textContent = linked ? '只更新解答，题目保持不变。' : b?.linkedAnswer ? '替换题目选区后，可单独审阅新解答。' : ''
  $('ask').textContent = askLabel
  if (local) {
    const draft = $('draft')
    draft.hidden = b?.status !== 'waiting'
    draft.value = draft.hidden ? '' : instruction + '\n' + JSON.stringify(contextFor(b))
  }
  $('branch').hidden = !b
  $('history').replaceChildren()
  for (const old of board.branches.slice(0,-1).reverse()) {
    const item = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = states[old.status] + ' · ' + old.prompt
    item.append(summary, old.quote + ' → ' + (old.reply || old.replacement || '无回复'))
    if (old.reply) item.append(forkButton(old))
    $('history').append(item)
  }
  if (b) {
    $('state').textContent = linked && b.status === 'review' ? '关联解答 · 待审阅'
      : linked && b.status === 'rejected' ? '已保留原解答'
      : states[b.status] + ' · ' + (b.card?'分支':b.node === 'question' ? '原题' : '解答') + ' · ' + b.prompt
    $('reply').textContent = b.reply || ''
    if (b.reply) $('reply').append(document.createElement('br'),forkButton(b))
    $('review').hidden = b.status !== 'review'
    $('before').textContent = b.quote
    $('after').textContent = b.replacement || ''
  }
  if (selection?.revision !== board.revision) selection = undefined
  if (!selection && b && !linked && b.revision === board.revision) {
    selection = { ...address(b.card || b.node), revision:b.revision, start:b.start, quote:b.quote }
  }
  $('quote').textContent = selection?.quote || '请先划选条件'
  status('已同步')
}

function addField(n,parent,title) {
  nodes.push(n)
  graph.add(n,parent,title)
  fields[n] = manuscript(n, () => {
    if (!board || busy) return
    stopWatching()
    graph.schedule()
    $('discard').hidden = !dirty().length
    selection = undefined
    $('quote').textContent = '请先划选条件'
    if (dirty().length) status('尚未保存，保存会使待处理提案过期')
    else {
      status('已同步')
      watchReply()
    }
  }, (quote,offset) => {
    if (!board || busy || dirty().length) return
    selection = { ...address(n), revision:board.revision, offset, quote }
    $('quote').textContent = quote
    status('已选中「'+(root(n)?(n==='question'?'原题':'解答'):board.cards[n].title)+'」中的文字')
  })
  if ($('toggle').getAttribute('aria-pressed')==='true') fields[n].showSource(true)
  if (board && !busy) fields[n].lock(false)
}
addField('question',null,'原题')
addField('answer','question','解答')
$('toggle').onclick = () => {
  const show = $('toggle').getAttribute('aria-pressed') !== 'true'
  selection = undefined
  $('quote').textContent = '请先划选条件'
  for (const n of nodes) fields[n].showSource(show)
  graph.schedule()
  $('toggle').setAttribute('aria-pressed',String(show))
  $('toggle').textContent = show ? '返回富文本' : 'Markdown 源码'
}

async function perform(action, editing = false) {
  if (busy || !board) return
  if (!editing && dirty().length) return status('请先保存正文')
  stopWatching()
  busy = true
  for (const n of nodes) fields[n].lock(true)
  for (const button of document.querySelectorAll('button')) button.disabled = true
  status('处理中…')
  try {
    await action()
    if (last()?.status === 'waiting') watchReply()
  }
  catch (e) { status('操作失败，可重试。' + e.message) }
  finally {
    busy = false
    for (const n of nodes) fields[n].lock(false)
    for (const button of document.querySelectorAll('button')) button.disabled = false
  }
}
const refresh = () => perform(async () => render(await call('get_workspace')))
$('refresh').onclick = refresh
$('discard').onclick = () => perform(async () => render(await call('get_workspace')), true)
$('save').onclick = () => perform(async () => {
  const changed = dirty()
  if (!changed.length) return status('没有更改')
  for (const node of changed) {
    board = await call('save_document', { ...address(node), revision:board.revision, body:fields[node].read() })
  }
  render(board)
}, true)
$('ask').onclick = () => {
  if (!board || busy) return
  const prompt = $('prompt').value.trim()
  if (!selection || !prompt) return status('请划选正文并填写追问')
  if (['waiting','review'].includes(last()?.status) && $('ask').textContent !== '确认替换当前分支') {
    $('ask').textContent = '确认替换当前分支'
    return status('再次点击会使当前提案过期')
  }
  return perform(() => sendFollowup(prompt))
}
const contextFor = b => ({ workspace:board.workspace, ...target(b), question:board.question, quote:b.quote, prompt:b.prompt })
const instruction = '仅用于本次 GitBrain 划词追问。请调用 stage_proposal，照抄 workspace、node、revision、request，reply 填完整回答，replacement 只替换 quote。若修改 question 影响解答，另用 linkedAnswer 给出按新题目重新求解的完整解答，供单独审阅。不要在回复中展示定位参数或要求手动刷新。'
const solvePrompt = '按当前题目重新求解，给出可替换原解答的完整答案。'
$('solve').onclick = () => perform(() => sendFollowup(solvePrompt, {
  node:'answer',revision:board.revision,start:0,quote:board.answer
}))
async function sendFollowup(prompt, range = selection) {
  $('ask').textContent = askLabel
  const {offset,...args} = range
  if (offset) args.start = offset()
  render(await call('begin_branch', { ...args, prompt }))
  if (local) return
  const b = last()
  const context = contextFor(b)
  // Keep routing information out of the visible transcript. Never send the board key.
  try {
    await app.updateModelContext({
      content:[{ type:'text', text:instruction + '\n' + JSON.stringify(context) }]
    }, { timeout:8000 })
  } catch {
    throw Error('宿主未接收画布上下文，追问未发送')
  }
  const text = prompt === solvePrompt ? prompt : '关于「' + b.quote + '」，' + prompt
  const result = await app.sendMessage({ role:'user', content:[{type:'text', text}] })
  if (result.isError) throw Error('宿主未接受消息')
}
for (const id of ['accept','reject']) {
  $(id).onclick = () => perform(async () => {
    const request = last().request
    render(await call('decide_proposal', { ...target(last()), accept:id === 'accept' }))
    if (last().linkedTo === request && last().status === 'review') {
      status('题目已更新，原解答未改动。请审阅建议解答。')
      $('review').scrollIntoView({block:'nearest'})
    }
  })
}
$('full').onclick = async () => {
  try {
    const mode = $('full').textContent === '展开全屏' ? 'fullscreen' : 'inline'
    const result = await app.requestDisplayMode({ mode })
    $('full').textContent = result.mode === 'fullscreen' ? '返回内联' : '展开全屏'
    if (mode !== result.mode) status('宿主未切换展示模式')
  } catch { status('全屏不可用，可继续内联操作') }
}
app.ontoolresult = result => {
  if (board || !result._meta?.board) return
  render(result._meta.board)
  // Report only renderer types on the initial read, never document content.
  const rendered = []
  if (document.querySelectorAll('.paper').length>=2) rendered.push('canvas')
  if (document.querySelector('#lines [data-child] path')) rendered.push('edges')
  if (document.querySelectorAll('.tiptap').length >= 2) rendered.push('tiptap')
  if (document.querySelector('.tiptap .katex')) rendered.push('katex')
  if (document.querySelector('.tiptap pre code')) rendered.push('code')
  if (document.querySelector('.tiptap :is(h1,h2,h3,h4,h5,h6)')) rendered.push('heading')
  perform(async () => render(await call('get_workspace',{rendered})))
}
if (local) {
  $('full').hidden = true
  document.querySelector('label[for=prompt]').textContent = '本地画布 · 追问需手动复制到 ChatGPT'
  const draft = document.createElement('textarea')
  draft.id = 'draft'
  draft.readOnly = draft.hidden = true
  draft.rows = 6
  draft.setAttribute('aria-label','复制到原聊天的追问文本')
  draft.onclick = () => draft.select()
  $('ask').after(draft)
  call('get_workspace').then(next => {
    render(next)
    for (const n of nodes) fields[n].lock(false)
    watchReply()
  }).catch(e => status(e.message))
} else app.connect().catch(e => status('连接失败。' + e.message))
