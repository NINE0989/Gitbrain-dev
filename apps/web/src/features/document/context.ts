import type { Editor } from '@tiptap/react'
import type { Passage, Selection, Query } from '@gitbrain/runtime'
import type { Scope } from './Manuscript.tsx'

export type { Turn } from '@gitbrain/runtime'

export function currentQuery(doc: Editor['state']['doc'], title: string,
  directions: string[], scope?: Scope):Omit<Query,'question'> {
  const passages: Passage[] = []
  let selection: Selection | undefined
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return
    const start = pos + 1, end = start + node.content.size
    const read = (a:number,b:number) => doc.textBetween(a,b,'\n',n => n.type.name === 'hardBreak' ? '\n' : '')
    const text = read(start,end)
    const index = passages.length
    const links=new Set<string>()
    node.descendants(child=>{
      const href=child.marks.find(mark=>mark.type.name==='link')?.attrs.href
      if (typeof href==='string' && links.size<6) links.add(href)
    })
    passages.push({ text, links:links.size?[...links]:undefined, heading: node.type.name === 'heading' ? node.attrs.level : undefined })
    if (scope && start < scope.to && end > scope.from) {
      if (!selection) selection = { first:index, last:index, prefix:read(start,Math.max(start,scope.from)), suffix:'' }
      selection.last = index
      selection.suffix = read(Math.min(scope.to,end),end)
    }
    return false
  })
  return { passages, selection, title, directions, focus: scope?.text || '' }
}
