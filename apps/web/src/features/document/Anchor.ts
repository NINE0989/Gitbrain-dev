import { formulaRect } from './mathSelection.ts'
import { useLayoutEffect, type RefObject } from 'react'
import type { Editor } from '@tiptap/react'
import type { Scope } from './Manuscript.tsx'

// Keep a virtual anchor when focus moves into the prompt and the DOM selection disappears.
export function useAnchor(editor: Editor, scope: Scope, panel: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const box = panel.current
    if (!box || editor.isDestroyed || editor.state.doc !== scope.snapshot) return
    const root = editor.view.dom
    const viewport = window.visualViewport
    const highlight = 'highlights' in CSS && typeof Highlight !== 'undefined'
    if (highlight) {
      const start = editor.view.domAtPos(scope.from, 1)
      const end = editor.view.domAtPos(scope.to, -1)
      const range = new Range()
      range.setStart(start.node, start.offset)
      range.setEnd(end.node, end.offset)
      CSS.highlights.set('assist-target', new Highlight(range))
    }
    function place() {
      if (!box || editor.isDestroyed || editor.state.doc !== scope.snapshot) return
      const start = formulaRect(root,scope.from,'from') ?? editor.view.coordsAtPos(scope.from, 1)
      const end = formulaRect(root,scope.to,'to') ?? editor.view.coordsAtPos(scope.to, -1)
      const backwards = scope.head === scope.from
      const cursor = backwards ? start : end
      const margin = 10
      const screenTop = viewport?.offsetTop ?? 0
      const screenLeft = Math.max(viewport?.offsetLeft ?? 0, root.closest('.board')?.getBoundingClientRect().left ?? 0)
      const right = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? document.documentElement.clientWidth) - margin
      const bottom = screenTop + (viewport?.height ?? window.innerHeight) - margin
      const top = Math.max(screenTop, document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + margin
      const below = bottom - end.bottom - margin
      const above = start.top - top - margin
      const useAbove = below < Math.min(above, 260) || (backwards && above >= 260)
      const room = useAbove ? above : below
      const height = Math.max(0, Math.min(bottom - top, Math.max(184, room)))
      box.style.maxHeight = height + 'px'
      box.style.setProperty('--room', height + 'px')
      box.style.maxWidth = Math.max(0, right - screenLeft - margin) + 'px'
      // When there is room, leave the start of the next line free for a new drag.
      const em = parseFloat(getComputedStyle(root).fontSize) * root.getBoundingClientRect().width / root.offsetWidth
      const gutter = Math.min(root.getBoundingClientRect().left + 8.6 * em, cursor.left + 4.5 * em)
      const x = Math.max(screenLeft + margin, Math.min(right - box.offsetWidth, Math.max(cursor.left - 26, gutter)))
      box.style.left = x + 'px'
      // Pin the edge nearest the selection. The answer can grow between
      // pointer move and pointer down, before ResizeObserver runs.
      if (useAbove) {
        const edge = Math.min(bottom, Math.max(top + height, start.top - margin))
        box.style.top = 'auto'
        box.style.bottom = 'calc(100% - ' + edge + 'px)'
      } else {
        box.style.bottom = 'auto'
        box.style.top = Math.max(top, Math.min(bottom - height, end.bottom + margin)) + 'px'
      }
      box.style.setProperty('--pin', Math.min(box.offsetWidth - 20, Math.max(18, cursor.left - x)) + 'px')
      box.dataset.side = useAbove ? 'above' : 'below'
    }
    let frame = 0
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(place)
    }
    const resize = new ResizeObserver(schedule)
    const drag = () => { box.style.pointerEvents = 'none'; box.style.opacity = '0' }
    const release = () => { box.style.pointerEvents = ''; box.style.opacity = ''; schedule() }
    root.addEventListener('pointerdown', drag)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    resize.observe(box)
    resize.observe(root)
    window.addEventListener('gitbrain:camera',schedule)
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    place()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      root.removeEventListener('pointerdown', drag)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('gitbrain:camera',schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule, true)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
      if (highlight) CSS.highlights.delete('assist-target')
    }
  }, [editor, scope, panel])
}
