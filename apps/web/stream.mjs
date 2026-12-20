// Convert provider SSE to a narrow event stream. Do not forward reasoning or provider metadata.
export async function* publicTokens(body) {
  let pending = ''
  let content = false
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  try {
    while (true) {
      const { value, done } = await reader.read()
      pending += value || ''
      const lines = pending.split('\n')
      pending = done ? '' : lines.pop()
      for (const raw of lines) {
        if (!raw.startsWith('data:')) continue
        const data = raw.slice(5).trim()
        if (!data) continue
        if (data === '[DONE]') {
          if (!content) throw Error('empty')
          return
        }
        const event = JSON.parse(data)
        if (event.error) throw Error('provider')
        const choice = event.choices?.[0]
        const text = choice?.delta?.content
        if (typeof text === 'string' && text) {
          if (text.trim()) content = true
          yield text
        }
        if (choice?.finish_reason) {
          if (choice.finish_reason !== 'stop' || !content) throw Error('incomplete')
          return
        }
      }
      if (done) throw Error('missing finish')
    }
  } finally { await reader.cancel().catch(() => {}) }
}
