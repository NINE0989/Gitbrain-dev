// One foreground generation per writing surface. Invalidate before aborting so a
// provider that ignores cancellation cannot publish queued chunks, even on retry.
export function generationSlot() {
  let active: AbortController | undefined
  function cancel() {
    const old = active
    active = undefined
    old?.abort()
    return !!old
  }
  return {
    cancel,
    begin() {
      cancel()
      const ticket = active = new AbortController()
      return {
        signal: ticket.signal,
        current: () => active === ticket,
        finish() { if (active === ticket) active = undefined }
      }
    }
  }
}

export async function readAnswer(response: Response, append: (fragment:string) => void, progress?:(phase:'searching'|'reading')=>void) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw Error(data.error || '请求失败，请重试。')
  }
  if (!response.body) throw Error('服务没有返回内容。')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      pending += value || ''
      const lines = pending.split('\n')
      pending = done ? '' : lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        const item = JSON.parse(line)
        if (item.phase==='searching' || item.phase==='reading') progress?.(item.phase)
        if (item.error) throw Error(item.error)
        if (typeof item.delta === 'string' && item.delta) append(item.delta)
        if (item.done) return
      }
      if (done) throw Error('回答中断了，已保留收到的文字。')
    }
  } finally { await reader.cancel().catch(() => {}) }
}
