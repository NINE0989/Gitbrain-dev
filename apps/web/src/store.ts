import { openDB, type DBSchema } from 'idb'
import { resolveChange, type DocumentHost, type Proposal, type Snapshot } from '@gitbrain/core'

export type Version = Snapshot & {
  number: number
  change?: Proposal
}

interface HistoryDB extends DBSchema {
  versions: { key: number; value: Version }
}

// One local demo document. The read and append share a transaction across tabs.
export function localDocument(seed: string, name = 'gitbrain-demo-v1') {
  const ready = openDB<HistoryDB>(name, 1, {
    upgrade(db) { db.createObjectStore('versions', { keyPath: 'number' }) }
  })
  const host: DocumentHost = {
    async commit(change) {
      const db = await ready
      const tx = db.transaction('versions', 'readwrite')
      const current = (await tx.store.openCursor(null, 'prev'))?.value
      if (!current) throw new Error('找不到原稿。')
      const { text } = resolveChange(current, change)
      const number = current.number + 1
      const next = { id: current.id, revision: String(number), number, text, change }
      await Promise.all([tx.store.add(next), tx.done])
      return next
    }
  }
  return {
    ...host,
    async history(): Promise<Version[]> {
      const db = await ready
      const tx = db.transaction('versions', 'readwrite')
      const versions = await tx.store.getAll()
      if (!versions.length) {
        const first = { id: 'demo', revision: '1', number: 1, text: seed }
        await Promise.all([tx.store.add(first), tx.done])
        return [first]
      }
      await tx.done
      return versions.reverse()
    },
    async close() { (await ready).close() }
  }
}
