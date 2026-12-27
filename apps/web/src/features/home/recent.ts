import {cleanTitle,title} from '../document/workspace.ts'

export type RecentTopic = { id: string; title: string; time: number }
const prefix = 'gitbrain:recent:'

export function remember(id:string, value:string) {
  try {
    const title=cleanTitle(value)
    const previous=localStorage.getItem(prefix+id)
    // Keep a restored copy distinguishable until the user renames it.
    const copy=title+' · 副本'
    let label=title
    try { if(previous && JSON.parse(previous)?.title===copy) label=copy } catch {}
    localStorage.setItem(prefix+id, JSON.stringify({ id, title:label, time: Date.now() }))
    window.dispatchEvent(new Event('gitbrain:recent'))
  }
  catch { /* The document still has a direct address. */ }
}

export function recent() {
  const rows:RecentTopic[] = []
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) {
      try {
        const row = JSON.parse(localStorage.getItem(key)!)
        if (row && key===prefix+row.id && /^(demo|[a-f0-9-]{36})$/.test(row.id) &&
          typeof row.title==='string' && Number.isFinite(row.time)) rows.push(row)
      } catch { /* A malformed entry must not hide the other topics. */ }
    }
  } catch { /* Keep the example accessible. */ }
  if (!rows.some(row=>row.id==='demo')) rows.push({ id:'demo', title, time:0 })
  return rows.sort((a,b)=>b.time-a.time)
}
