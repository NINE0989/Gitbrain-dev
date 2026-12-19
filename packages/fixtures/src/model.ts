import type { ModelPort } from '@gitbrain/runtime'

// Resolve in any order, including after abort. No keys, timers or network calls.
export function controlledModel() {
  const pending: Array<{
    input: Parameters<ModelPort['generate']>[0]
    signal: AbortSignal
    resolve(text: string): void
    reject(reason: Error): void
  }> = []
  const model: ModelPort = {
    generate(input, signal) {
      return new Promise((resolve, reject) => {
        pending.push({ input: structuredClone(input), signal, resolve, reject })
      })
    }
  }
  return { model, pending }
}
