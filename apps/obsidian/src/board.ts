import { MarkdownView, Notice, type Editor, type View, type TFile } from 'obsidian'
import type { EditorView } from '@codemirror/view'
import {
  anchor,
  paragraph,
  locate as findQuote,
  short as truncate,
  place,
  uid,
  type Anchor,
  type Box
} from './domain.ts'
import { action, ask, Dialog, foot } from './ui.ts'
import { answerText } from './links.ts'
import { compare } from './review.ts'
import type GitBrain from './main.ts'

// Keep undocumented Canvas internals here. Never read/replace a live .canvas on disk.
export type Card = Box & {
  id: string
  nodeEl: HTMLElement
  isEditing: boolean
  child?: { editor?: Editor & { cm?: EditorView } }
  getData(): { type: string; text?: string; file?: string; subpath?: string }
}
type Wire = {
  id: string
  unknownData?: { gitbrain?: Anchor & { version: number } }
  from: { node: Card }
  to: { node: Card }
  lineGroupEl?: Element
  lineEndGroupEl?: Element
  labelElement?: { wrapperEl?: HTMLElement }
}
type Canvas = {
  view: { file: TFile }
  wrapperEl: HTMLElement
  readonly: boolean
  nodes: Map<string, Card>
  edges: Map<string, Wire>
  selection: Set<Card>
  importData: (data: unknown) => void
  requestSave: () => void
  selectOnly: (n: Card) => void
  zoomToFit: () => void
}
export type Row = { id: string; title: string; text: string; file?: TFile; node: Card }
type Point = { left: number; top: number; width: number; height: number }
function activeText(n: Card) {
  return n.isEditing ? n.child?.editor : undefined
}
function pointRect(rect: Point, frame: Element | null): Point {
  if (!(frame instanceof HTMLElement)) return rect
  const f = frame.getBoundingClientRect(),
    sx = f.width / frame.offsetWidth,
    sy = f.height / frame.offsetHeight
  return {
    left: f.left + rect.left * sx,
    top: f.top + rect.top * sy,
    width: rect.width * sx,
    height: rect.height * sy
  }
}
function locate(n: Card, ref: Anchor) {
  const cm = activeText(n)?.cm,
    scope = cm?.contentDOM || n.nodeEl.querySelector('.markdown-preview-view')
  if (!scope) return []
  const doc = scope.ownerDocument,
    walk = doc.createTreeWalker(scope, 4),
    runs: [number, Text][] = []
  let s = '',
    t
  while ((t = walk.nextNode() as Text | null)) {
    if (
      !t.length ||
      t.parentElement?.closest(
        '.inline-title,.metadata-container,.cm-gutters,button,svg,.collapse-indicator,.copy-code-button'
      )
    )
      continue
    runs.push([s.length, t])
    s += t.data
  }
  const at = findQuote(s, ref)
  if (at < 0) return []
  const first = runs.findLast(([k]) => k <= at),
    end = at + ref.quote.length,
    last = runs.findLast(([k]) => k < end)
  if (!first || !last) return []
  const r = doc.createRange()
  r.setStart(first[1], at - first[0])
  r.setEnd(last[1], end - last[0])
  const box = n.nodeEl.getBoundingClientRect(),
    frame = doc.defaultView?.frameElement ?? null
  return Array.from(r.getClientRects(), (r) => pointRect(r, frame)).filter(
    (r) =>
      r.width > 0 &&
      r.height > 0 &&
      r.top >= box.top &&
      r.top + r.height <= box.bottom &&
      r.left >= box.left - 1 &&
      r.left + r.width <= box.right + 1
  )
}
export class Board {
  g: GitBrain
  c?: Canvas
  tools?: HTMLElement
  compareBtn?: HTMLElement
  bound = new Map<Document, () => void>()
  edge?: Wire
  layer?: HTMLElement
  raf = 0
  constructor(g: GitBrain) {
    this.g = g
    g.registerInterval(window.setInterval(() => this.tick(), 180))
    g.registerDomEvent(
      document,
      'pointerover',
      (e) => {
        if (e.target instanceof Element) this.hover(e.target)
      },
      true
    )
    g.registerDomEvent(
      document,
      'pointerout',
      (e) => {
        if (!e.relatedTarget) this.clearLink()
      },
      true
    )
    g.addCommand({
      id: 'compare',
      name: '对照所选白板卡片',
      callback: () => {
        void this.readSelection().catch((e) => new Notice(String(e)))
      }
    })
  }
  reset() {
    this.clearLink()
    this.tools?.remove()
    this.tools = undefined
    for (const off of this.bound.values()) off()
    this.bound.clear()
    this.c = undefined
  }
  tick() {
    const ws = this.g.app.workspace
    const view = ws.getActiveViewOfType(MarkdownView)
      ? undefined
      : ws.getLeavesOfType('canvas').find((l) => l === ws.activeLeaf)?.view
    const c = (view as (View & { canvas?: Canvas }) | undefined)?.canvas
    if (this.c !== c || (c && !this.tools)) {
      this.reset()
      this.c = c
      if (c?.wrapperEl && typeof c.nodes?.values === 'function' && typeof c.edges?.values === 'function') {
        const t = (this.tools = c.wrapperEl.createDiv({ cls: 'gl-toolbar' }))
        t.onpointerdown = t.onmousedown = (e) => e.stopPropagation()
        action(t, '划词探索', () => this.pick(), false, 'git-branch').addClass('gl-btn')
        this.compareBtn = action(t, '对照', () => this.readSelection(), false, 'columns-2')
        this.compareBtn.addClass('gl-btn')
      }
    }
    if (!c || !this.tools || !this.compareBtn) return
    const count = this.selectedNodes().length
    const label = count >= 2 ? '对照 ' + count + ' 张' : '对照'
    if (this.compareBtn.lastChild!.textContent !== label) this.compareBtn.lastChild!.textContent = label
    this.compareBtn.classList.toggle('gl-primary', count >= 2)
    const docs = new Set<Document>()
    for (const n of c.nodes.values()) {
      const doc = activeText(n)?.cm?.dom.ownerDocument
      if (!doc) continue
      docs.add(doc)
      if (this.bound.has(doc)) continue
      const pick = (e: MouseEvent | KeyboardEvent) => {
        if (e.type === 'keyup' && !e.shiftKey) return
        const pos = pointRect(
          { left: 'clientX' in e ? e.clientX : 0, top: 'clientY' in e ? e.clientY : 0, width: 0, height: 0 },
          doc.defaultView?.frameElement ?? null
        )
        window.setTimeout(() => {
          if (this.c === c) this.pick(pos)
        }, 38)
      }
      const hide = () => this.g.hide()
      doc.addEventListener('mouseup', pick, true)
      doc.addEventListener('keyup', pick, true)
      doc.addEventListener('pointerdown', hide, true)
      this.bound.set(doc, () => {
        doc.removeEventListener('mouseup', pick, true)
        doc.removeEventListener('keyup', pick, true)
        doc.removeEventListener('pointerdown', hide, true)
      })
    }
    for (const [doc, off] of this.bound)
      if (!docs.has(doc)) {
        off()
        this.bound.delete(doc)
      }
  }
  selectedNodes() {
    const c = this.c
    return Array.from(c?.selection || [])
      .filter((v) => c?.nodes.get(v.id) === v)
      .sort((a, b) => a.y - b.y || a.x - b.x)
  }
  pick(pos?: Point) {
    const c = this.c
    if (c?.nodes)
      for (const n of c.nodes.values()) {
        const ed = activeText(n),
          raw = ed?.getSelection(),
          quote = raw?.trim()
        if (!ed || !raw || !quote) continue
        const data = n.getData()
        if (data.type !== 'text' && !(data.type === 'file' && data.file?.endsWith('.md') && !data.subpath))
          continue
        const start = ed.posToOffset(ed.getCursor('from')) + raw.indexOf(quote),
          s = ed.getValue()
        const ref = anchor(s, start, quote),
          path = c.view.file.path
        const open = () =>
          ask(
            this.g,
            quote,
            async (a) => {
              const row = await this.read(n)
              this.check(c, path)
              if (!row || row.text !== s || c.nodes.get(n.id) !== n) throw Error('原卡片已变动，请重新选择。')
              this.add(c, [n], { type: 'text', text: answerText(a) }, ref)
            },
            true,
            paragraph(s, start, quote)
          )
        if (pos)
          this.g.popup(pos.left || n.nodeEl.getBoundingClientRect().left, pos.top || 200, quote, open, true)
        else
          try {
            open()
          } catch (e) {
            new Notice(String(e))
          }
        return
      }
    if (!pos) {
      const m = new Dialog(this.g.app, '在白板上追问')
      for (const text of [
        '双击文字卡或整篇笔记卡，选中一句话，点「向右追问」。',
        '悬停回答或连线，查看原句。原句不可见时先滚动原卡片。',
        '拖框选中两张以上卡片，点「对照」，一起整理成笔记。'
      ])
        m.contentEl.createEl('p', { text })
      foot(m.contentEl, '卡片、标签和连线保存在当前白板。')
      m.open()
    }
  }
  check(c: Canvas, path: string) {
    if (this.c !== c || c.readonly || c.view.file?.path !== path || !c.importData || !c.requestSave)
      throw Error('白板不可编辑、版本不支持或已切换。')
  }
  add(
    c: Canvas,
    origins: Card[],
    data: { type: 'text'; text: string } | { type: 'file'; file: string },
    ref?: Anchor
  ) {
    this.check(c, c.view.file.path)
    const n = origins.reduce((a, b) => (a.x + a.width > b.x + b.width ? a : b))
    const height =
      data.type === 'file' ? 360 : Math.min(490, Math.max(225, 130 + Math.ceil(data.text.length / 20) * 27))
    const id = uid(),
      node = { id, ...data, ...place(n, [...c.nodes.values()], height) }
    const edges = origins.map((o) => ({
      id: uid(),
      fromNode: o.id,
      fromSide: 'right',
      toNode: id,
      toSide: 'left',
      label: ref ? truncate(ref.quote, 9) : '收束',
      ...(ref ? { gitbrain: { version: 1, ...ref } } : {})
    }))
    c.importData({ nodes: [node], edges })
    c.requestSave()
    if (!c.nodes.has(id) || edges.some((e) => !c.edges.has(e.id))) throw Error('未能完整添加，请检查白板。')
    c.selectOnly?.(c.nodes.get(id)!)
    window.setTimeout(() => {
      if (this.c === c && c.nodes.has(id)) c.zoomToFit?.()
    }, 90)
  }
  async read(n: Card): Promise<Row | undefined> {
    const d = n.getData()
    let text = activeText(n)?.getValue() ?? d.text,
      file: TFile | undefined
    if (d.type === 'file' && d.file?.endsWith('.md') && !d.subpath) {
      file = this.g.file(d.file)
      text = text ?? (await this.g.app.vault.cachedRead(file))
    } else if (d.type !== 'text') return
    if (!text?.trim()) return
    return {
      id: n.id,
      title: file?.basename || truncate(text.split('\n')[0]!.replace(/^#+\s*/, ''), 42),
      text,
      file,
      node: n
    }
  }
  async readSelection() {
    const c = this.c,
      nodes = this.selectedNodes()
    if (!c || nodes.length < 2) throw Error('请先框选至少两张卡片。')
    const path = c.view.file.path,
      rows: Row[] = []
    for (const n of nodes) {
      const r = await this.read(n)
      if (!r) throw Error('请选择有内容的文字卡或完整 Markdown 笔记卡。')
      rows.push(r)
    }
    const verify = async () => {
      for (const r of rows) {
        const cur = await this.read(r.node)
        if (c.nodes.get(r.id) !== r.node || cur?.text !== r.text || cur.file !== r.file)
          throw Error('所选卡片已变化，请重新对照。')
      }
      this.check(c, path)
    }
    compare(this.g, rows, c.view.file, verify, (file) => {
      if (this.c !== c || c.view.file?.path !== path || rows.some((r) => c.nodes.get(r.id) !== r.node))
        throw Error('白板已切换。')
      this.add(c, nodes, { type: 'file', file: file.path })
    })
  }
  hover(target: Element) {
    const c = this.c
    if (!c?.edges?.values || !this.tools) return
    const node = target.closest('.canvas-node')
    const edge = [...c.edges.values()].find(
      (e) =>
        e.unknownData?.gitbrain?.version === 1 &&
        typeof e.unknownData.gitbrain.quote === 'string' &&
        e.unknownData.gitbrain.quote.length > 0 &&
        typeof e.unknownData.gitbrain.before === 'string' &&
        typeof e.unknownData.gitbrain.after === 'string' &&
        (e.to.node?.nodeEl === node ||
          e.lineGroupEl?.contains(target) ||
          e.labelElement?.wrapperEl?.contains(target))
    )
    if (this.edge === edge) return
    this.clearLink()
    if (!edge) return
    this.edge = edge
    const parts = [edge.labelElement?.wrapperEl, edge.lineGroupEl, edge.lineEndGroupEl].filter(
      (t): t is Element => !!t
    )
    const layer = (this.layer = c.wrapperEl.createDiv({ cls: 'gl-layer' }))
    layer.innerHTML =
      '<svg width="100%" height="100%"><path/><circle r="3.5"/><circle r="3.5"/></svg><div class="gl-boxes"></div><div class="gl-note"></div>'
    const from = edge.from.node,
      to = edge.to.node,
      ref = edge.unknownData!.gitbrain!
    from.nodeEl.classList.add('gl-origin')
    to.nodeEl.classList.add('gl-target')
    const svg = layer.querySelector('svg')!,
      boxes = layer.children[1] as HTMLElement,
      notice = layer.lastChild as HTMLElement
    let lastVisible: boolean | undefined
    const draw = () => {
      if (!layer.isConnected || this.c !== c || c.edges.get(edge.id) !== edge) {
        this.clearLink()
        return
      }
      const base = layer.getBoundingClientRect(),
        fromBox = from.nodeEl.getBoundingClientRect(),
        b = to.nodeEl.getBoundingClientRect()
      const rects = locate(from, ref),
        a = rects.at(-1)
      if (lastVisible !== !!a) {
        lastVisible = !!a
        for (const part of parts) part.classList.toggle('gl-soft', !!a)
        svg.style.display = a ? 'block' : 'none'
        notice.hidden = !!a
      }
      if (!a) notice.textContent = '「' + truncate(ref.quote) + '」不在可见范围或已改动，请核对来源。'
      while (boxes.children.length > rects.length) boxes.lastChild!.remove()
      rects.forEach((r, i) => {
        const h = (boxes.children[i] as HTMLElement) || boxes.createDiv({ cls: 'gl-highlight' })
        Object.assign(h.style, {
          left: r.left - base.left + 'px',
          top: r.top - base.top + 'px',
          width: r.width + 'px',
          height: r.height + 'px'
        })
      })
      if (a) {
        const right = b.left + b.width / 2 >= fromBox.left + fromBox.width / 2
        const x = a.left - base.left + (right ? a.width : 0),
          y = a.top - base.top + a.height + 1
        const X = b.left - base.left + (right ? 0 : b.width),
          Y = b.top - base.top + b.height / 2
        const rim = (right ? fromBox.right : fromBox.left) - base.left
        const d = Math.max(18, Math.abs(X - rim) * 0.48) * (right ? 1 : -1)
        svg.children[0]!.setAttribute(
          'd',
          'M' +
            x +
            ',' +
            y +
            ' L' +
            rim +
            ',' +
            y +
            ' C' +
            (rim + d) +
            ',' +
            y +
            ' ' +
            (X - d) +
            ',' +
            Y +
            ' ' +
            X +
            ',' +
            Y
        )
        for (const [dot, u, v] of [
          [svg.children[1]!, x, y],
          [svg.children[2]!, X, Y]
        ] as const) {
          dot.setAttribute('cx', String(u))
          dot.setAttribute('cy', String(v))
        }
      }
      this.raf = requestAnimationFrame(draw)
    }
    draw()
  }
  clearLink() {
    cancelAnimationFrame(this.raf)
    this.edge?.labelElement?.wrapperEl?.classList.remove('gl-soft')
    this.edge?.lineGroupEl?.classList.remove('gl-soft')
    this.edge?.lineEndGroupEl?.classList.remove('gl-soft')
    this.edge?.from.node?.nodeEl?.classList.remove('gl-origin')
    this.edge?.to.node?.nodeEl?.classList.remove('gl-target')
    this.layer?.remove()
    this.edge = undefined
  }
}
