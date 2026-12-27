import { MarkdownView, Notice, type TFile } from 'obsidian'
import type GitBrain from './main.ts'
import type { Row } from './board.ts'
import { digest, newPath, short } from './domain.ts'
import { action, Dialog, foot, tools } from './ui.ts'
import { endpoint } from './model.ts'

export function compare(
  g: GitBrain,
  rows: Row[],
  board: TFile,
  verify: () => Promise<void>,
  attach: (f: TFile) => void
) {
  const m = new Dialog(g.app, '对照阅读 · ' + rows.length + ' 张卡片'),
    p = m.contentEl,
    model = g.model
  m.modalEl.addClass('gl-modal')
  const list = p.createDiv({ cls: 'gl-grid' })
  for (const r of rows) {
    const panel = list.createDiv({ cls: 'gl-panel' })
    foot(panel, r.file ? '笔记卡片' : '文字卡片')
    panel.createEl('h3', { cls: 'gl-title', text: r.title })
    const body = panel.createDiv({ cls: 'gl-body' })
    for (const para of r.text.split(/\n{2,}/)) {
      const header = para.match(/^#{1,6}\s+(.+)$/)
      if (!r.file && header?.[1] === r.title) continue
      body.createEl(header ? 'h4' : 'p', { text: header?.[1] ?? para })
    }
  }
  const input = p.createEl('input', { cls: 'gb-input', type: 'text' })
  input.value = '比较各自的解释，写一则读书笔记，指出共同点和分歧。'
  input.hidden = !model
  foot(
    p,
    model
      ? '将以上卡片和要求发送至 ' + endpoint(model).host + ' · ' + model.name
      : '离线示例 · 摘录各卡首段，示例主题附预写比较。'
  )
  const bar = tools(p)
  action(bar, '关闭', () => m.close())
  const run = async (manual: boolean) => {
    await verify()
    const materials = rows.map((r) => r.title + '\n' + r.text).join('\n\n---\n\n')
    const text = manual ? '' : await m.generate(model, input.value, materials, () => digest(rows))
    if (g.dead || m.abort.signal.aborted || (!manual && !text)) return
    review(g, rows, board, verify, attach, text, manual ? '手动整理' : (model?.name ?? '离线示例'), () =>
      m.close()
    )
  }
  action(bar, '手动整理', () => run(true))
  action(bar, '收束成笔记', () => run(false), true, 'git-merge')
  m.open()
}

function review(
  g: GitBrain,
  rows: Row[],
  board: TFile,
  verify: () => Promise<void>,
  attach: (f: TFile) => void,
  text: string,
  mode: string,
  done: () => void
) {
  const { vault, workspace, fileManager } = g.app
  const m = new Dialog(g.app, '审阅收束稿'),
    p = m.contentEl
  const targets = [...new Set(rows.map((r) => r.file).filter((f): f is TFile => !!f))]
  const choice = p.createEl('select', { cls: 'gb-input' })
  choice.createEl('option', { text: '新建笔记并放回白板', value: '' })
  for (const f of targets) choice.createEl('option', { value: f.path, text: '追加到 ' + f.path })
  const title = p.createEl('input', { cls: 'gb-input', type: 'text' })
  title.value = short(board.basename.replace(/ · 探索( \d+)?$/, ''), 32) + ' · 对照笔记'
  const input = p.createEl('textarea', { cls: 'gb-input gb-draft' })
  input.value = text
  input.placeholder = '写下你的结论…'
  const info = foot(p, mode + '  /  核对正文与来源，确认后保存。')
  const preview = p.createDiv({ cls: 'gb-preview' })
  const target = () => targets.find((f) => f.path === choice.value)
  const path = () => choice.value || newPath(title.value, 'md', (s) => !!vault.getAbstractFileByPath(s))
  const sources = () =>
    [...targets, board]
      .filter((f) => f !== target())
      .map((f) => fileManager.generateMarkdownLink(f, path()))
      .join(' · ')
  const sourceList = () =>
    ['来源  ' + sources(), ...rows.filter((r) => !r.file).map((r) => '白板文字卡 · ' + r.title)].join('\n')
  const paint = () => {
    title.hidden = !!choice.value
    try {
      preview.setText(path() + '\n' + sourceList())
    } catch {
      preview.setText('请检查笔记标题。')
    }
  }
  choice.onchange = title.oninput = paint
  paint()
  const bar = tools(p)
  action(bar, '返回对照', () => m.close())
  action(
    bar,
    '确认保存',
    async () => {
      await verify()
      if (g.dead || m.abort.signal.aborted) return
      const draft = input.value.trim(),
        dest = target(),
        name = path()
      if (!draft) throw Error('请先填写正文。')
      if ((choice.value && !dest) || preview.textContent !== name + '\n' + sourceList()) {
        paint()
        throw Error('文件或来源已变化，请重新核对。')
      }
      const body = draft + '\n\n---\n\n' + sourceList() + '\n\n*GitBrain · ' + mode + '*\n'
      let result: TFile
      if (dest) {
        const original = rows.find((r) => r.file === dest)!.text
        const open = workspace
          .getLeavesOfType('markdown')
          .find((l) => l.view instanceof MarkdownView && l.view.file === dest)
        const append = (s: string) => {
          if (s !== original) throw Error('目标笔记已更改，请重新对照。')
          return '\n\n## 对照笔记\n\n' + body
        }
        if (open?.view instanceof MarkdownView) {
          const ed = open.view.editor
          ed.replaceRange(append(ed.getValue()), ed.offsetToPos(original.length))
        } else await vault.process(dest, (s) => s + append(s))
        result = dest
      } else {
        result = await vault.create(name, body)
        try {
          attach(result)
        } catch {
          new Notice('笔记已保存，白板未能同步添加卡片。')
        }
      }
      info.setText('已保存')
      m.close()
      done()
      new Notice('已保存到 ' + result.path)
      await workspace.getLeaf('tab').openFile(result)
    },
    true,
    'check'
  )
  m.open()
}
