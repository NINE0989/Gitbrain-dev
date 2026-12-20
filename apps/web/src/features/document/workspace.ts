import type { JSONContent } from '@tiptap/react'
import type { Evidence, Manuscript, Version } from '../../store.ts'

export const title = 'GitBrain 产品方案'
export const seed = [
  '用户需求\n整理一份项目文档时，作者常常会同时探索几种方案。在选定方向后，作者需要把决定写回原稿，并保留作出选择的理由。',
  '首期产品形态\n第一版将以独立 Web 应用上线，提供分支探索与文稿编辑功能。',
  '验收标准\n作者可以从不同讨论中选取材料，逐段审阅修改建议。交付时只导出正式文稿，保留本地版本历史。'
].join('\n\n')

export type Clip = { id: string; label: string; text: string }
export type Draft = Manuscript & { base: number; evidence: Evidence[]; restoredFrom?: number }

function block(type: string, text: string): JSONContent {
  return { type, ...(type === 'heading' ? { attrs: { level: 2 } } : {}),
    content: text ? [{ type: 'text', text }] : [] }
}

// Older revisions stay intact. Convert only when opening their plain-text paragraphs.
export function contentOf(version: Version): Manuscript {
  return version.content ?? { title, body: { type: 'doc', content: version.text.split('\n\n').flatMap(part => {
    const i = part.indexOf('\n')
    return i < 0 ? [block('paragraph', part)] :
      [block('heading', part.slice(0, i)), block('paragraph', part.slice(i + 1))]
  }) } }
}
export function fromHead(version: Version): Draft {
  return { ...contentOf(version), base: version.number, evidence: [] }
}

export const draftKey = 'gitbrain:editor:1'
export const clipKey = 'gitbrain:clips:1'
// Keep per-tab edits authoritative. A fresh tab may recover the most recent
// local backup only if its base still matches the saved revision.
const recovery='gitbrain:recovery:'
const backups=new Map<string,string>()
export const unsaved=new Set<string>()
export function persistDraft(key:string,draft:Draft|null) {
  if (draft) unsaved.add(key)
  else unsaved.delete(key)
  try {
    if (draft) {
      const raw=JSON.stringify(draft)
      sessionStorage.setItem(key,raw)
      localStorage.setItem(recovery+key,raw)
      backups.set(key,raw)
    } else {
      sessionStorage.removeItem(key)
      if (backups.has(key) && localStorage.getItem(recovery+key)===backups.get(key))
        localStorage.removeItem(recovery+key)
      backups.delete(key)
    }
    return true
  } catch {return false}
}
export function loadDraft(head: Version, key = draftKey): Draft {
  try {
    const own = sessionStorage.getItem(key)
    const item = own ?? localStorage.getItem(recovery+key)
    if (item) {
      const d = JSON.parse(item)
      if ((own || d.base===head.number) && d.body?.type === 'doc' && typeof d.title === 'string' && Array.isArray(d.evidence)) return d
    }
  } catch { /* Browser storage is optional. */ }
  return fromHead(head)
}
export function loadClips(key = clipKey): Clip[] {
  try {
    const items = sessionStorage.getItem(key)
    if (items) return JSON.parse(items)
    if (key !== clipKey) return []
    const legacy = JSON.parse(sessionStorage.getItem('gitbrain:demo:workspace:1') || '{}')
    const clips: Clip[] = legacy.custom || []
    for (const e of [legacy.active, ...(legacy.saved ?? [])]) {
      if (e?.text && e.text !== e.target.original) clips.push({
        id: crypto.randomUUID(), label: '旧版草稿 · v' + e.target.base.revision, text: e.text
      })
    }
    return clips
  } catch { return [] }
}

export function dirty(draft: Draft, head: Version) {
  const current = contentOf(head)
  return draft.base !== head.number || draft.title !== current.title || draft.source !== current.source ||
    JSON.stringify(draft.directions) !== JSON.stringify(current.directions) ||
    JSON.stringify(draft.body) !== JSON.stringify(current.body)
}

export function cleanTitle(value: string) { return value.trim() || '未命名文稿' }
export function exportName(value: string) {
  return cleanTitle(value).replace(/[\\/:*?"<>|]/g, '-').slice(0, 120) + '.md'
}
