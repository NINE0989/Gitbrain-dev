import { App } from '@modelcontextprotocol/ext-apps'

const app = new App({ name: 'GitBrain', version: '0.1.0' }, {})
const $ = id => document.getElementById(id)
const nodes = ['question','answer']
const states = { waiting:'等待回复', review:'待审阅', accepted:'已采纳', rejected:'已拒绝', stale:'已过期' }
let board, selection, busy = false
const dirty = () => nodes.filter(n => $(n).value !== board[n])
const status = text => $('status').textContent = text
const last = () => board.branches.at(-1)
const target = ({ node, revision, request }) => ({ node, revision, request })

async function call(name, args = {}, options) {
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
  status('等待 ChatGPT 回复，提案将自动显示')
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
      status('等待 ChatGPT 回复，提案将自动显示')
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
  for (const n of nodes) if ($(n).value !== board[n]) $(n).value = board[n]
  const b = last()
  $('ask').textContent = '发送追问'
  $('branch').hidden = !b
  $('history').replaceChildren()
  for (const old of board.branches.slice(0,-1).reverse()) {
    const item = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = states[old.status] + ' · ' + old.prompt
    item.append(summary, old.quote + ' → ' + (old.reply || '无回复'))
    $('history').append(item)
  }
  if (b) {
    $('state').textContent = states[b.status] + ' · ' + (b.node === 'question' ? '原题' : '解答') + ' · ' + b.prompt
    $('reply').textContent = b.reply || ''
    $('review').hidden = b.status !== 'review'
    $('before').textContent = b.quote
    $('after').textContent = b.replacement || ''
  }
  if (selection?.revision !== board.revision) selection = undefined
  if (!selection && b && b.revision === board.revision) {
    selection = { node:b.node, revision:b.revision, start:b.start, quote:b.quote }
  }
  $('quote').textContent = selection?.quote || '请先划选条件'
  status('已同步')
}

for (const n of nodes) {
  const field = $(n)
  field.onselect = () => {
    if (!board || dirty().length || field.selectionStart === field.selectionEnd) return
    const start = field.selectionStart
    const quote = field.value.slice(start, field.selectionEnd)
    selection = { node:n, revision:board.revision, start, quote }
    $('quote').textContent = quote
  }
  field.oninput = () => {
    stopWatching()
    $('discard').hidden = !dirty().length
    selection = undefined
    $('quote').textContent = '请先划选条件'
    if (dirty().length) status('尚未保存，保存会使待处理提案过期')
    else {
      status('已同步')
      watchReply()
    }
  }
}

async function perform(action, editing = false) {
  if (busy || !board) return
  if (!editing && dirty().length) return status('请先保存正文')
  stopWatching()
  busy = true
  for (const n of nodes) $(n).readOnly = true
  for (const button of document.querySelectorAll('button')) button.disabled = true
  status('处理中…')
  try {
    await action()
    if (last()?.status === 'waiting') watchReply()
  }
  catch (e) { status('操作失败，可重试。' + e.message) }
  finally {
    busy = false
    for (const n of nodes) $(n).readOnly = false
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
    board = await call('save_document', { node, revision:board.revision, body:$(node).value })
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
async function sendFollowup(prompt) {
  $('ask').textContent = '发送追问'
  render(await call('begin_branch', { ...selection, prompt }))
  const b = last()
  const context = { workspace:board.workspace, ...target(b), question:board.question, quote:b.quote, prompt }
  // Keep routing information out of the visible transcript. Never send the board key.
  const instruction = '仅用于本次 GitBrain 划词追问。请调用 stage_proposal，照抄 workspace、node、revision、request，reply 填完整回答，replacement 只替换 quote。不要在回复中展示定位参数或要求手动刷新。'
  try {
    await app.updateModelContext({
      content:[{ type:'text', text:instruction + '\n' + JSON.stringify(context) }]
    }, { timeout:8000 })
  } catch {
    throw Error('宿主未接收画布上下文，追问未发送')
  }
  const text = '关于「' + b.quote + '」，' + prompt
  const result = await app.sendMessage({ role:'user', content:[{type:'text', text}] })
  if (result.isError) throw Error('宿主未接受消息')
}
for (const id of ['accept','reject']) {
  $(id).onclick = () => perform(async () => render(await call('decide_proposal', { ...target(last()), accept:id === 'accept' })))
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
  refresh()
}
app.connect().catch(e => status('连接失败。' + e.message))
