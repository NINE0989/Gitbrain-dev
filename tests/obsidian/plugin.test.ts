import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { anchor, paragraph, locate, place, newPath, matcher, digest } from '../../apps/obsidian/src/domain.ts'
import { endpoint, complete } from '../../apps/obsidian/src/model.ts'

test('定位同一选文，拒绝歧义与改写', () => {
  const s = '甲写水火合一，乙写水火相克'
  const r = anchor(s, s.lastIndexOf('水火'), '水火')
  assert.equal(locate('引文' + s, r), s.lastIndexOf('水火') + 2)
  assert.equal(locate('乙写水火相克。乙写水火相克', anchor('乙写水火相克', 2, '水火')), -1)
  assert.equal(locate('乙写火水相克', r), -1)
  assert.equal(locate('任意文本', { quote: '', before: '', after: '' }), -1)
})
test('新节点从右侧避让，占用的原坐标不改变', () => {
  const a = { x: 0, y: 0, width: 400, height: 200 },
    b = { ...a, x: 512 },
    c = { ...b, y: 260 }
  const row = place(a, [c, a, b], 190)
  assert.equal(row.x, 512)
  assert.ok(row.y > 460)
  assert.equal(c.y, 260)
})
test('新建文件同名自动递增，阻止输入路径', () => {
  assert.equal(
    newPath('笔记', 'md', (p) => ['笔记.md', '笔记 2.md'].includes(p)),
    '笔记 3.md'
  )
  for (const n of ['', '../覆盖', 'a:b', 'a/b', '.hidden'])
    assert.throws(() => newPath(n, 'canvas', () => false))
})
test('本地原句优先，离线摘录来自实际材料', () => {
  const match = matcher(anchor('天使倒水', 0, '天使倒水'), '倾倒的图像')
  assert.ok(match('动作', '天使倒水').score > match('图像', '只有倾倒').score)
  assert.equal(match('无关', '无关').score, 0)
  assert.match(digest([{ title: '甲', text: '## 标题\n\n第一句\n第二句' }]), /第一句/)
})
test('拒绝远程明文、地址内凭据和无密钥的远程配置', () => {
  const args = { name: 'test', key: 'fake' }
  for (const url of [
    'http://example.org',
    'https://u:p@example.org',
    'https://example.org/?key=test',
    'file:///tmp',
    'http://localhost.example.org'
  ])
    assert.throws(() => endpoint({ ...args, url }))
  assert.throws(() => endpoint({ name: 'test', key: '', url: 'https://example.org' }))
})
test('对兼容端点仅发送问题与选材，拒绝跳转、错误、空回答和取消请求', async (t) => {
  const calls: string[] = []
  const server = createServer(async (req, res) => {
    calls.push(req.url!)
    let data = ''
    for await (const chunk of req) data += chunk
    const body = JSON.parse(data)
    assert.equal(req.headers.authorization, 'Bearer dummy')
    assert.deepEqual(JSON.parse(body.messages[1].content), { question: '问', materials: '所选句子' })
    if (req.url === '/redirect') res.writeHead(302, { Location: '/leak' })
    if (req.url === '/fail') res.writeHead(401)
    res.end(req.url === '/empty' ? '{}' : JSON.stringify({ choices: [{ message: { content: '已收到' } }] }))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const addr = server.address()
  assert.ok(addr && typeof addr === 'object')
  const run = (path: string, signal = new AbortController().signal) =>
    complete(
      { url: 'http://127.0.0.1:' + addr.port + path, key: 'dummy', name: 'demo' },
      '问',
      '所选句子',
      signal
    )
  assert.equal(await run('/ok'), '已收到')
  await assert.rejects(run('/redirect'), /302/)
  await assert.rejects(run('/fail'), /401/)
  await assert.rejects(run('/empty'), /未收到有效/)
  await assert.rejects(run('/cancel', AbortSignal.abort()))
  assert.deepEqual(calls, ['/ok', '/redirect', '/fail', '/empty'])
})

test('附上原段只取当前段，不携带前后笔记内容或超长文本', () => {
  const text = '私密内容\n\n水与火相遇。\n\n后面的内容'
  assert.equal(paragraph(text, text.indexOf('火'), '火'), '水与火相遇。')
  assert.equal(paragraph('水'.repeat(2000), 0, '水'), '')
  assert.equal(paragraph(text, 0, '火'), '')
})
