import type { Capture, CapturePort, WorkspaceBridge } from '@gitbrain/core/v1'

export const prefix = 'GitBrain/1\n'

// Cross-host imports are plain data. Never accept host commands, IDs or HTML.
export function selection(input: unknown): Capture {
  const data = input as Partial<Capture> | null
  if (data?.version !== 1 || typeof data.text !== 'string' || !data.text.trim() ||
      data.text.length > 32000 || typeof data.title !== 'string' || data.title.length > 300)
    throw Error('请选择 1 至 32000 个字符，并检查来源标题。')
  const value: Capture = { version: 1, title: data.title.trim(), text: data.text.trim() }
  if (!data.url) return value
  if (typeof data.url !== 'string' || data.url.length > 2048 || !URL.canParse(data.url))
    throw Error('来源地址无效。')
  const url = new URL(data.url)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw Error('仅接受不含登录凭据的网页地址。')
  // Query strings and fragments can contain private tokens.
  return { ...value, url: url.origin + url.pathname }
}

export function pack(value: Capture) {
  return prefix + JSON.stringify(selection(value))
}

export function unpack(raw: string): Capture {
  if (!raw.startsWith(prefix) || raw.length > 200000) throw Error('无法识别的摘录格式。')
  return selection(JSON.parse(raw.slice(prefix.length)))
}

export async function transfer(source: CapturePort, target: WorkspaceBridge) {
  const input = await source.capture()
  if (!input) return 'cancelled'
  return target.importSelection(selection(input))
}
