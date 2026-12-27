import type {Materials} from './features/document/provenance.ts'
import { openDB, type DBSchema } from 'idb'
import { Conflict, propose, resolveChange, select, type Proposal, type Snapshot } from '@gitbrain/core'
import type { JSONContent } from '@tiptap/react'

export type Evidence = { label: string; text: string; inserted: string; node?:string; branch?:string }
export type Manuscript = { title: string; body: JSONContent; materials?:Materials; directions?: string[]; source?: string }

export type Version = Snapshot & {
  number: number
  change?: Proposal
  restoredFrom?: number
  timestamp?: number
  content?: Manuscript
  evidence?: Evidence[]
}

interface HistoryDB extends DBSchema {
  versions: { key: number; value: Version }
}

// Reading the index must never initialise a missing document, even if an
// outdated recent entry or another tab still refers to its id.
export async function latestVersion(id:string) {
  const db=await openDB<HistoryDB>(id==='demo'?'gitbrain-demo-v1':'gitbrain-topic-'+id,undefined,{
    upgrade(_db,_old,_next,tx) { tx.abort() }
  })
  try { return (await db.transaction('versions').store.openCursor(null,'prev'))?.value }
  finally { db.close() }
}

// One version history per topic. The read and append share a transaction across tabs.
export function localDocument(seed: string, name = 'gitbrain-demo-v1', content?: Manuscript, evidence?:Evidence[]) {
  const ready = openDB<HistoryDB>(name, 1, {
    upgrade(db) { db.createObjectStore('versions', { keyPath: 'number' }) }
  })
  const host = {
    async commit(change: Proposal, restoredFrom?: number) {
      const db = await ready
      const tx = db.transaction('versions', 'readwrite')
      const current = (await tx.store.openCursor(null, 'prev'))?.value
      if (!current) throw new Error('找不到原稿。')
      const { text } = resolveChange(current, change)
      const number = current.number + 1
      const next = { id: current.id, revision: String(number), number, text,
        change: restoredFrom ? undefined : change, restoredFrom, timestamp: Date.now() }
      await Promise.all([tx.store.add(next), tx.done])
      return next
    }
  }
  return {
    ...host,
    async publish(base: Version, content: Manuscript, markdown: string, evidence: Evidence[], restoredFrom?: number) {
      const db = await ready
      const tx = db.transaction('versions', 'readwrite')
      const last = (await tx.store.openCursor(null, 'prev'))?.value
      if (!last || base.id !== last.id || base.number !== last.number || base.revision !== last.revision) {
        throw new Conflict()
      }
      const number = last.number + 1
      const next: Version = { id: last.id, number, revision: String(number), timestamp: Date.now(),
        text: markdown, content, evidence, restoredFrom }
      await Promise.all([tx.store.add(next), tx.done])
      return next
    },
    async restore(current: Version, previous: Version) {
      const { id, revision, text } = current
      return host.commit(propose(select({ id, revision, text }, 0, text.length), previous.text), previous.number)
    },
    async history(): Promise<Version[]> {
      const db = await ready
      const tx = db.transaction('versions', 'readwrite')
      const versions = await tx.store.getAll()
      if (!versions.length) {
        const first: Version = { id: content ? name : 'demo', content, evidence, revision: '1', number: 1, text: seed }
        await Promise.all([tx.store.add(first), tx.done])
        return [first]
      }
      await tx.done
      return versions.reverse()
    },
    async close() { (await ready).close() }
  }
}
