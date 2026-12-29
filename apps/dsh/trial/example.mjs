import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

// Fixed examples only. Do not echo, save, forward or interpret instructions as tools.
const samples = {
  chat: `**谁最容易错过末班车？**

图书馆闭馆后，想回宿舍的人可能在同一时间到站。要赶末班车的同学，最担心的是车会不会停。

建议保留图书馆和宿舍区两个必停站，在沿线选一个小站试行按需停靠。

下一步可以分别问候车人和司机，哪些情况下会错过停车请求？`,
  start: `## 从图书馆到宿舍

晚上十点半，学生走出图书馆，手机刚好没电。即使不能在线预约，也要能搭上末班车。

## 停靠规则

图书馆与宿舍区每班必停。先选一个中途站测试按需停靠，末班车仍停所有站。

## 待验证的问题

1. 站台上的人怎么知道司机已经收到请求？
2. 站台按钮故障时，能否及时恢复每站停靠？`,
  continue: `## 试点怎么评估

先记录一周每站必停的行程，再比较同一时段按需停靠的班次。分别记录漏接人数、候车时间和全程用时。只要有人因设备故障被漏接，就暂停试点。`,
  selection: `**没有手机，也能上车。** 在站台设置带灯的实体按钮。按下后显示“已请求”，司机确认后变为“本班停靠”。若设备离线，调度员把该站改为每班必停。`,
  driver: `**从司机视角看。** 到站前由车载设备播报一次停靠提示。司机无需在行驶中操作手机。没有收到确认或站台设备离线时，按必停站处理。`,
  risk: `**可能漏接谁？** 赶车的人来不及按键，视障同学看不见灯，第一次乘车的人不懂规则。把语音提示和明确的站牌纳入试点，末班车仍停所有站。`,
  converge: `## 试点建议

保留图书馆和宿舍区的固定停靠，仅在一个中途站试行按需停靠。乘客能用站台按钮请求停车，司机通过车载设备接收提示。

末班车、设备故障和请求状态不明时，每站必停。试点结束后先核对漏接记录，再比较行程用时，决定是否扩大范围。`
}

function content(value) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(part => part?.text).join('\n')
  return ''
}

export function exampleAnswer({ messages, system }) {
  const prompt = content(system) || content(messages.find(m => m.role === 'system')?.content)
  const last = content(messages.findLast(m => m.role === 'user')?.content)
  if (/session title|conversation title|会话标题/i.test(prompt) && !/GitBrain|可编辑的 Markdown 文稿/.test(prompt))
    return '校园夜间巴士 · 示例'
  if (prompt.includes('判断两段学习材料')) {
    let pair
    try { pair=JSON.parse(last) } catch {}
    const bus=Array.isArray(pair) && pair.length===2 && pair.every(text=>/站台|司机|车载|请求|停靠|末班车/.test(text)) &&
      pair.some(text=>/司机|车载/.test(text)) && pair.some(text=>/请求|按需停靠|按钮/.test(text))
    return JSON.stringify(bus ? {relation:'相互补充',reason:'一处说明何时需要停车，另一处从司机一侧补充了停靠条件。'} :
      {relation:'无关',reason:'本地示例只演示校园巴士案例，请核对这两段原文后自行决定。'})
  }
  if (prompt.includes('只提交增量修改')) {
    const block = last.match(/【(\d+) · 可替换】/)
    if (block && last.includes('七天'))
      return '@@ replace '+block[1]+'\n试用期为七天，从首次启用时起计满 168 小时。'
    return '@@ after '+(block?.[1] || '1')+'\n遇到站台设备故障，司机应恢复每站停靠。'
  }
  if (last.includes('试用条款') || last.includes('七天')) {
    if (last.includes('本次输入：')) return '## 试用条款\n\n试用期为七天。\n\n## 无障碍\n\n所有操作均可通过键盘完成。'
    return '从首次启用时起计满 168 小时。'
  }
  let key = 'chat'
  if (prompt.includes('范围的整理') || last.includes('本次要求：')) key = 'converge'
  else if (prompt.includes('可编辑的 Markdown 文稿') || last.includes('本次输入：'))
    key = prompt.includes('追加到当前文末') ? 'continue' : 'start'
  else if (prompt.includes('围绕 selection') || last.includes('用户要求：')) {
    const question = last.split('用户要求：').at(-1)
    key = /司机|驾驶/.test(question) ? 'driver' :
      /反例|风险|漏接|反对|质疑/.test(question) ? 'risk' : 'selection'
  }
  return samples[key] + '\n\n*本地示例 · 虚构场景，未调用真实模型*'
}

async function answer(request, response, key) {
  const path = request.url.split('?')[0]
  const messages = path === '/v1/messages'
  if (request.method !== 'POST' || (!messages && path !== '/v1/chat/completions'))
    return response.writeHead(404).end()
  if (messages ? request.headers['x-api-key'] !== key : request.headers.authorization !== 'Bearer ' + key)
    return response.writeHead(401).end()
  const chunks = []
  let length = 0
  for await (const part of request) {
    length += part.length
    if (length > 2 ** 20) return response.writeHead(413).end()
    chunks.push(part)
  }
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (!Array.isArray(body?.messages)) return response.writeHead(400).end()
  const text = exampleAnswer(body)
  const id = randomUUID()
  const model = 'gitbrain-example'
  const created = Math.floor(Date.now() / 1000)
  if (!messages && !body.stream) {
    response.writeHead(200, { 'content-type': 'application/json' })
    return response.end(JSON.stringify({ id, model, created, object: 'chat.completion',
      choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }))
  }
  response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' })
  const send = item => response.write((messages ? 'event: ' + item.type + '\n' : '') +
    'data: ' + JSON.stringify(item) + '\n\n')
  const chat = (delta, reason = null) => send({ id, model, created, object: 'chat.completion.chunk',
    choices: [{ index: 0, delta, finish_reason: reason }] })
  if (messages) {
    send({ type: 'message_start', message: { id, model, type: 'message', role: 'assistant',
      content: [], usage: { input_tokens: 0, output_tokens: 0 } } })
    send({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
  } else chat({ role: 'assistant' })
  for (const piece of text.match(/.{1,6}/gsu)) {
    if (response.destroyed) return
    if (messages) send({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: piece } })
    else chat({ content: piece })
    await delay(35)
  }
  if (messages) {
    send({ type: 'content_block_stop', index: 0 })
    send({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: text.length } })
    send({ type: 'message_stop' })
  } else {
    chat({}, 'stop')
    response.write('data: [DONE]\n\n')
  }
  response.end()
}

export function exampleServer(key) {
  return createServer((request, response) => {
    answer(request, response, key).catch(() => {
      if (!response.headersSent) response.writeHead(400)
      response.end()
    })
  })
}
