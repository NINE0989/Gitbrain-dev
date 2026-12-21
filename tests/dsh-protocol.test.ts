import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pack, selection, unpack} from '../packages/bridge/src/index.ts'
import {
  ExcerptError,
  LONG_SELECTION_MESSAGE,
  TITLE_FALLBACK,
  createSnapshot,
  normalizeSessionTitle,
  packSnapshot,
  snapshotSelection,
} from '../apps/dsh/bundle/src/protocol.ts'

function failure(run: () => unknown): ExcerptError {
  try {
    run()
  } catch (error) {
    assert.ok(error instanceof ExcerptError)
    return error
  }
  assert.fail('expected ExcerptError')
}

test('snapshot packing matches @gitbrain/bridge byte-for-byte and carries no URL or message identity', () => {
  const raw = '  **Markdown 字面** <img src=x onerror="alert(1)">\n\n    缩进 `code` 🌿 &amp;\n'
  const snapshot = createSnapshot({
    sessionId: 'session-private-not-on-the-wire',
    title: '  会话标题  ',
    text: raw,
  })
  const expected = selection({version: 1, title: '会话标题', text: raw})
  assert.deepEqual(snapshot, {
    sessionId: 'session-private-not-on-the-wire',
    title: expected.title,
    text: expected.text,
  })
  const wire = packSnapshot(snapshot)
  assert.equal(wire, pack(expected))
  assert.match(wire, /^GitBrain\/1\n/)
  assert.ok(wire.includes('<img src=x onerror='))
  assert.ok(wire.includes('**Markdown 字面**'))
  assert.ok(wire.includes('🌿'))
  const payload = JSON.parse(wire.slice('GitBrain/1\n'.length))
  assert.deepEqual(Object.keys(payload).sort(), ['text', 'title', 'version'])
  assert.equal(payload.version, 1)
  assert.equal(payload.title, '会话标题')
  assert.equal(payload.text, expected.text)
  for (const absent of ['url', 'messageId', 'sessionId', 'offset']) {
    assert.equal(Object.hasOwn(payload, absent), false)
  }
  assert.deepEqual(unpack(wire), expected)

  const tampered = {...snapshot, url: 'https://example.org/private', messageId: 'message-1'}
  const tamperedPayload = JSON.parse(packSnapshot(tampered).slice('GitBrain/1\n'.length))
  assert.deepEqual(Object.keys(tamperedPayload).sort(), ['text', 'title', 'version'])
})

test('selection is read exactly once per snapshot and changed selections are never cached', () => {
  let reads = 0
  const first = snapshotSelection(() => {
    reads += 1
    return '  第一句  '
  }, 'session-a', '标题')
  assert.equal(reads, 1)
  assert.equal(first.text, '第一句')

  let current = '第一句'
  const snapshot = () => snapshotSelection(() => current, 'session-a', '标题')
  assert.equal(snapshot().text, '第一句')
  current = '第二句'
  assert.equal(snapshot().text, '第二句')

  for (const value of [null, '', '   ', '\n\t ']) {
    reads = 0
    const error = failure(() => snapshotSelection(() => {
      reads += 1
      return value
    }, 'session-a', '标题'))
    assert.equal(error.code, 'empty')
    assert.equal(reads, 1)
  }
})

test('null, empty and whitespace-only selections fail with a readable empty-selection error', () => {
  for (const text of [null, undefined, '', '   ', '\n\t  ']) {
    const error = failure(() => createSnapshot({sessionId: 's', title: '标题', text}))
    assert.equal(error.code, 'empty')
    assert.match(error.message, /没有读到可复制的选区/)
  }
})

test('text limits follow bridge rules: raw length is checked before trimming', () => {
  const atLimit = 'a'.repeat(32_000)
  const snapshot = createSnapshot({sessionId: 's', title: '标题', text: atLimit})
  assert.equal(snapshot.text, atLimit)
  assert.equal(packSnapshot(snapshot), pack({version: 1, title: '标题', text: atLimit}))

  const overLimit = 'a'.repeat(32_001)
  const error = failure(() => createSnapshot({sessionId: 's', title: '标题', text: overLimit}))
  assert.equal(error.code, 'too-long')
  assert.equal(error.message, LONG_SELECTION_MESSAGE)

  const paddedLimit = '  ' + 'a'.repeat(31_996) + '  '
  assert.equal(paddedLimit.length, 32_000)
  assert.equal(createSnapshot({sessionId: 's', title: '标题', text: paddedLimit}).text.length, 31_996)
  const paddedOver = ' ' + 'a'.repeat(32_000)
  assert.equal(failure(() => createSnapshot({sessionId: 's', title: '标题', text: paddedOver})).code, 'too-long')
})

test('title fallback, 300-unit boundary, trimming and surrogate safety', () => {
  for (const input of [undefined, null, '', '   ', '\n', {}, 42]) {
    assert.equal(normalizeSessionTitle(input), TITLE_FALLBACK)
  }
  const title300 = '题'.repeat(300)
  assert.equal(normalizeSessionTitle(title300), title300)
  assert.equal(normalizeSessionTitle(title300 + '多').length, 300)
  assert.equal(normalizeSessionTitle('  ' + title300 + '  '), title300)
  const snapshot = createSnapshot({sessionId: 's', title: title300 + '多', text: '原文'})
  assert.equal(snapshot.title, title300)
  assert.equal(packSnapshot(snapshot), pack({version: 1, title: title300, text: '原文'}))
  assert.equal(createSnapshot({sessionId: 's', title: '   ', text: '原文'}).title, TITLE_FALLBACK)

  const emoji = '😀'
  const fit = 'a'.repeat(298) + emoji
  assert.equal(fit.length, 300)
  assert.equal(normalizeSessionTitle(fit), fit)
  const cut = 'a'.repeat(299) + emoji
  assert.equal(cut.length, 301)
  const safe = normalizeSessionTitle(cut)
  assert.equal(safe, 'a'.repeat(299))
  assert.equal(safe.length, 299)
  assert.equal(/[\uD800-\uDFFF]$/.test(safe), false)
})

test('CRLF and lone-CR input keeps bridge semantics and round-trips through pack/unpack', () => {
  const raw = '第一行\r\n\r\n    缩进\r尾行'
  const snapshot = createSnapshot({sessionId: 's', title: '行尾', text: raw})
  const expected = selection({version: 1, title: '行尾', text: raw})
  assert.deepEqual({version: 1, title: snapshot.title, text: snapshot.text}, expected)
  const wire = packSnapshot(snapshot)
  assert.equal(wire, pack(expected))
  assert.equal(unpack(wire).text, raw)
  assert.deepEqual(unpack(wire), expected)
  assert.ok(wire.includes('\\r\\n'))
})
