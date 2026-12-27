import { MarkdownView, Notice, editorInfoField, type Editor, type TFile } from 'obsidian'
import { StateEffect, StateField, type EditorState } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { anchor, paragraph, locate, short, uid, type Entry } from './domain.ts'
import { Capture } from './legacy.ts'
import { action, ask, Dialog, foot, Preferences, tools } from './ui.ts'
import { Board } from './board.ts'
import { related } from './links.ts'
import type { Model } from './model.ts'

const refresh = StateEffect.define<null>()
class Cards extends WidgetType {
  g: GitBrain
  rows: Entry[]
  rev: number
  constructor(g: GitBrain, rows: Entry[]) {
    super()
    this.g = g
    this.rows = rows
    this.rev = g.rev
  }
  eq(o: Cards) {
    return (
      this.rev === o.rev &&
      this.rows.length === o.rows.length &&
      this.rows.every((r, i) => r.id === o.rows[i]?.id)
    )
  }
  toDOM(view: EditorView) {
    const root = view.dom.ownerDocument.createElement('div')
    root.className = 'gb-inline'
    for (const r of this.rows) this.g.card(root, r)
    return root
  }
}

export default class GitBrain extends Capture {
  rows: Entry[] = []
  rev = 0
  dead = false
  model?: Model
  pop?: HTMLElement
  board!: Board
  field!: StateField<DecorationSet>
  async onload() {
    super.onload()
    this.rows = (await this.loadData())?.rows ?? []
    this.addSettingTab(new Preferences(this))
    this.board = new Board(this)
    this.field = StateField.define<DecorationSet>({
      create: (s) => this.decorate(s),
      update: (old, tr) =>
        tr.docChanged || tr.effects.some((e) => e.is(refresh)) ? this.decorate(tr.state) : old,
      provide: (f) => EditorView.decorations.from(f)
    })
    this.registerEditorExtension(this.field)
    this.addCommand({
      id: 'ask',
      name: '追问选文',
      callback: () => {
        const view = this.view()
        if (view) this.pick(view)
        else this.board.pick()
      }
    })
    this.addCommand({ id: 'log', name: '查看笔记追问记录', callback: () => this.history() })
    this.addRibbonIcon('git-branch', 'GitBrain · 笔记追问记录', () => this.history())
    this.registerEvent(
      this.app.workspace.on('file-open', () => {
        this.hide()
        window.setTimeout(() => this.redraw(), 100)
      })
    )
    this.registerEvent(
      this.app.vault.on('rename', (file, old) => {
        const affected = this.rows.filter((r) => r.path === old || r.path.startsWith(old + '/'))
        if (!affected.length) return
        for (const r of affected) r.path = file.path + r.path.slice(old.length)
        void this.update()
      })
    )
    this.registerDomEvent(
      document,
      'pointerdown',
      (e) => {
        if (!this.pop?.contains(e.target as Node)) this.hide()
      },
      true
    )
    this.registerDomEvent(
      document,
      'keydown',
      (e) => {
        if (e.key === 'Escape') this.hide()
      },
      true
    )
    this.registerDomEvent(
      document,
      'mouseup',
      (e) => {
        if (e.button !== 0 || !(e.target instanceof Element) || this.pop?.contains(e.target)) return
        const el = e.target.closest('.gb-answer')
        if (el) {
          const sel = window.getSelection(),
            quote = sel?.toString().trim()
          const parent = this.rows.find((r) => r.id === el.getAttribute('data-id'))
          if (!parent || !quote || !el.contains(sel!.anchorNode) || !el.contains(sel!.focusNode)) return
          this.popup(e.clientX, e.clientY, quote, () =>
            ask(this, quote, (a) => {
              if (!this.rows.includes(parent)) throw Error('上级回答已移除。')
              this.rows.push({
                ...anchor(parent.answer, parent.answer.indexOf(quote), quote),
                ...a,
                id: uid(),
                path: parent.path,
                parent: parent.id
              })
              return this.update()
            })
          )
          return
        }
        if (!e.target.closest('.markdown-source-view .cm-content') || e.target.closest('.gb-inline')) return
        const view = this.view()
        if (view && view.containerEl.contains(e.target))
          window.setTimeout(() => {
            if (!this.dead && this.view() === view && view.editor.getSelection().trim()) this.pick(view, e)
          }, 35)
      },
      true
    )
    this.app.workspace.onLayoutReady(() => this.redraw())
  }
  view() {
    return this.app.workspace.getActiveViewOfType(MarkdownView)
  }
  onunload() {
    this.dead = true
    this.model = undefined
    this.hide()
    this.board?.reset()
  }
  hide() {
    this.pop?.remove()
    this.pop = undefined
  }
  popup(x: number, y: number, quote: string, fn: () => void, canvas = false) {
    this.hide()
    const p = (this.pop = document.body.createDiv({ cls: 'gl-pop' }))
    p.onpointerdown = p.onmousedown = (e) => {
      e.preventDefault()
      e.stopPropagation()
    }
    p.createSpan({ cls: 'gl-quote', text: short(quote, 14) })
    action(
      p,
      canvas ? '向右追问' : '追问',
      () => {
        this.hide()
        fn()
      },
      true,
      'git-branch'
    ).addClass('gl-btn', 'gl-primary')
    p.style.left = Math.max(12, Math.min(innerWidth - p.offsetWidth - 12, x - 80)) + 'px'
    p.style.top = (y + p.offsetHeight + 28 < innerHeight ? y + 14 : y - p.offsetHeight - 8) + 'px'
  }
  pick(view: MarkdownView, e?: MouseEvent) {
    const ed = view.editor,
      raw = ed.getSelection(),
      quote = raw.trim(),
      path = view.file?.path
    if (!path || !quote || quote.length > 600) {
      new Notice('请在笔记正文选择 1 至 600 字。')
      return
    }
    const start = ed.posToOffset(ed.getCursor('from')) + raw.indexOf(quote),
      text = ed.getValue()
    const ref = anchor(text, start, quote)
    const open = () =>
      ask(
        this,
        quote,
        (a) => {
          if (
            view.file?.path !== path ||
            ed.getValue() !== text ||
            !view.containerEl.isConnected ||
            locate(text, ref) !== start
          )
            throw Error('来源已变化或选文不唯一，请重新划词。')
          this.rows.push({ ...ref, ...a, id: uid(), path })
          return this.update()
        },
        false,
        paragraph(text, start, quote)
      )
    if (e) this.popup(e.clientX, e.clientY, quote, open)
    else
      try {
        open()
      } catch (err) {
        new Notice(String(err))
      }
  }
  decorate(s: EditorState) {
    const info = s.field(editorInfoField, false)
    if (!(info instanceof MarkdownView) || !info.file) return Decoration.none
    const rows = this.rows.filter((r) => r.path === info.file?.path && !r.parent && r.quote)
    if (!rows.length) return Decoration.none
    const text = s.doc.toString(),
      groups = new Map<number, Entry[]>(),
      decs = []
    for (const r of rows) {
      const at = locate(text, r)
      if (at < 0) continue
      const end = at + r.quote.length,
        pos = s.doc.lineAt(end).to
      decs.push(Decoration.mark({ class: 'gb-mark' }).range(at, end))
      if (!groups.has(pos)) groups.set(pos, [])
      groups.get(pos)!.push(r)
    }
    for (const [pos, group] of groups)
      decs.push(Decoration.widget({ widget: new Cards(this, group), side: 1, block: true }).range(pos))
    return Decoration.set(decs, true)
  }
  redraw() {
    if (this.dead) return
    for (const l of this.app.workspace.getLeavesOfType('markdown')) {
      if (!(l.view instanceof MarkdownView)) continue
      const cm = (l.view.editor as Editor & { cm?: EditorView }).cm
      if (cm?.state.field(this.field, false)) cm.dispatch({ effects: refresh.of(null) })
    }
  }
  async update() {
    this.rev++
    this.redraw()
    await this.saveData({ rows: this.rows })
  }
  card(root: HTMLElement, r: Entry) {
    const card = root.createDiv({ cls: 'gb-card' }),
      top = tools(card)
    action(
      top,
      short(r.question, 38),
      () => {
        r.folded = !r.folded
        return this.update()
      },
      false,
      r.folded ? 'chevron-right' : 'chevron-down'
    )
    foot(top, r.mode)
    if (r.folded) return
    const body = card.createDiv({ cls: 'gb-answer', text: r.answer })
    body.dataset.id = r.id
    const bottom = tools(card)
    action(bottom, '关联笔记', () => related(this, r), false, 'link')
    action(bottom, '放到白板', () => related(this, r, true), false, 'layout-dashboard')
    for (const child of this.rows.filter((c) => c.parent === r.id)) this.card(card, child)
  }
  history() {
    const m = new Dialog(this.app, '笔记追问记录')
    if (!this.rows.length) foot(m.contentEl, '在笔记中划选一段文字，点击「追问」。')
    for (const r of [...this.rows].reverse()) {
      const row = m.contentEl.createDiv({ cls: 'gb-history' })
      foot(row, r.path + '  /  ' + r.mode)
      row.createEl('strong', { text: r.question })
      row.createDiv({ cls: 'gb-answer', text: r.answer })
      action(
        tools(row),
        '回到原文',
        async () => {
          const f = this.file(r.path)
          let root = r
          while (root.parent) {
            const a = this.rows.find((x) => x.id === root.parent)
            if (!a) break
            root = a
          }
          m.close()
          const leaf = this.app.workspace.getLeaf(false)
          await leaf.openFile(f, { state: { mode: 'source' } })
          if (!(leaf.view instanceof MarkdownView)) return
          const ed = leaf.view.editor,
            i = locate(ed.getValue(), root)
          if (i < 0) {
            new Notice('原文已修改或定位不唯一，保留历史回答。')
            return
          }
          const range = { from: ed.offsetToPos(i), to: ed.offsetToPos(i + root.quote.length) }
          ed.setSelection(range.from, range.to)
          ed.scrollIntoView(range, true)
        },
        false,
        'arrow-up-left'
      )
    }
    m.open()
  }
  file(path: string): TFile {
    const file = this.app.vault.getFileByPath(path)
    if (!file) throw Error('找不到来源文件，请核对路径。')
    return file
  }
}
