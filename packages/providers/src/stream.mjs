import { sourceNotes } from './web.ts'

// Convert provider SSE to a narrow event stream. Do not forward reasoning or provider metadata.
export async function* publicTokens(body, progress=()=>{}) {
  let pending = ''
  let content = ''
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
          if (!content.trim()) throw Error('empty')
          return
        }
        const event = JSON.parse(data)
        if (event.error) throw Error('provider')
        const choice = event.choices?.[0]
        const eventType=choice?.server_tool_event?.type
        if (eventType==='call_started') progress('searching')
        if (eventType==='call_completed') progress('reading')
        const text = choice?.delta?.content
        if (typeof text === 'string' && text) {
          content += text
          yield text
        }
        if (choice?.finish_reason) {
          if (choice.finish_reason !== 'stop' || !content.trim()) throw Error('incomplete')
          const notes=sourceNotes(content,choice.delta?.annotations,choice.delta?.server_tool_calls)
          if (notes) yield notes
          return
        }
      }
      if (done) throw Error('missing finish')
    }
  } finally { await reader.cancel().catch(() => {}) }
}
