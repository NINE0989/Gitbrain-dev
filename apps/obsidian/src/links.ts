import { MarkdownView, Notice, type TFile } from 'obsidian'
import { locate, matcher, newPath, short, uid, type Entry } from './domain.ts'
import { action, Dialog, foot, tools } from './ui.ts'
import type GitBrain from './main.ts'

function rootOf(g: GitBrain, r: Entry) {
  while (r.parent) {
    const parent = g.rows.find((x) => x.id === r.parent)
    if (!parent) throw Error('找不到原始追问。')
    r = parent
  }
  return r
}

export async function related(g: GitBrain, r: Entry, board = false) {
  const { vault, metadataCache: cache, fileManager, workspace } = g.app,
    source = g.file(r.path)
  const root = rootOf(g, r)
  const current = workspace.getActiveViewOfType(MarkdownView)
  if (!current || current.file !== source) throw Error('请回到原笔记后操作。')
  const ed = current.editor,
    initial = ed.getValue()
  const check = () => {
    if (
      current.file !== source ||
      source.path !== r.path ||
      !current.containerEl.isConnected ||
      ed.getValue() !== initial ||
      locate(initial, root) < 0
    )
      throw Error('原笔记已变化或选文不唯一，请回到原文核对。')
  }
  check()
  const m = new Dialog(g.app, board ? '放到新白板' : '关联本地笔记'),
    p = m.contentEl
  p.createDiv({ cls: 'gb-excerpt', text: '「' + short(r.quote, 44) + '」  /  ' + source.basename })
  const hint = foot(p, '正在当前库内查找…')
  const list = p.createDiv({ cls: 'gb-candidates' })
  m.open()
  const match = matcher(r, r.answer + ' ' + r.question)
  const existing = new Set(Object.keys(cache.resolvedLinks[source.path] ?? {}))

  const files = vault
    .getMarkdownFiles()
    .filter((f) => f !== source && cache.getFileCache(f)?.frontmatter?.['gitbrain-ignore'] !== true)
  files.sort(
    (a, b) => Number(existing.has(b.path)) - Number(existing.has(a.path)) || b.stat.mtime - a.stat.mtime
  )
  const results = []
  for (const file of files.slice(0, 160)) {
    if (m.abort.signal.aborted || g.dead) return
    if (file.stat.size > 500000) continue
    let body: string
    try {
      body = await vault.cachedRead(file)
    } catch {
      continue
    }
    const { score, reason } = match(file.basename, body.slice(0, 16000))
    const linked =
      existing.has(file.path) || initial.includes(fileManager.generateMarkdownLink(file, source.path))
    if (score || linked) results.push({ file, score, reason, linked })
  }
  results.sort((a, b) => b.score - a.score)
  hint.setText(
    (board ? '原笔记和问答会一起放入白板。可勾选更多笔记。' : '勾选后预览，确认才会在原笔记末尾追加链接。') +
      (files.length > 160 ? ' 只检索关联及最近 160 篇。' : '')
  )
  const chosen = new Set<TFile>()
  const preview = p.createDiv({ cls: 'gb-preview' })
  const link = (file: TFile) => fileManager.generateMarkdownLink(file, source.path)
  const missing = () => [...chosen].filter((f) => !existing.has(f.path) && !initial.includes(link(f)))
  const patch = () => missing().map(link).join(' · ')
  function paint() {
    preview.setText(board ? '白板将包含 ' + (chosen.size + 2) + ' 张卡片' : patch() || '尚未选择新链接')
  }
  for (const { file, reason, linked } of results.slice(0, 10)) {
    const row = list.createDiv({ cls: 'gb-option' })
    const label = row.createEl('label')
    const input = label.createEl('input', { type: 'checkbox' })
    input.disabled = linked && !board
    if (board && linked && chosen.size < 3) {
      input.checked = true
      chosen.add(file)
    }
    input.onchange = () => {
      if (input.checked) chosen.add(file)
      else chosen.delete(file)
      paint()
    }
    const data = label.createDiv()
    data.createDiv({ text: file.basename })
    foot(data, [linked ? '已有链接' : '', file.parent?.name, reason].filter(Boolean).join('  /  '))
    action(row, '查看', async () => {
      m.close()
      await workspace.getLeaf('tab').openFile(file)
    })
  }
  if (!results.length) foot(list, '没有找到匹配笔记，可以先把这组问答放到白板。')
  paint()
  const bar = tools(p)
  action(bar, '取消', () => m.close())
  const proceed = async (toBoard: boolean) => {
    check()
    for (const f of chosen) if (g.file(f.path) !== f) throw Error('候选笔记已变动，请重新打开。')
    if (toBoard) {
      await createBoard(g, r, root, [...chosen])
      m.close()
      return
    }
    const line = patch()
    if (!line || preview.textContent !== line) throw Error('请选择尚未添加的链接，核对预览。')
    ed.replaceRange((initial.endsWith('\n') ? '\n' : '\n\n') + line, ed.offsetToPos(initial.length))
    m.close()
    new Notice('已追加内部链接，可在原笔记撤销。')
  }
  if (!board) action(bar, '只放到白板', () => proceed(true))
  action(bar, board ? '创建白板' : '确认追加链接', () => proceed(board), true)
}

export function answerText(a: { question: string; answer: string; mode: string }) {
  return '### ' + a.question.replaceAll('\n', ' ') + '\n\n' + a.answer + '\n\n*GitBrain · ' + a.mode + '*'
}
async function createBoard(g: GitBrain, r: Entry, root: Entry, files: TFile[]) {
  const { vault, workspace } = g.app
  const source = g.file(r.path)
  const path = newPath(
    source.basename.slice(0, 60) + ' · 探索',
    'canvas',
    (p) => !!vault.getAbstractFileByPath(p)
  )
  const from = uid(),
    to = uid()
  const nodes = [
    { id: from, type: 'file', file: r.path, x: 0, y: 0, width: 432, height: 340 },
    {
      id: to,
      type: 'text',
      text: (r.parent ? '摘自回答「' + r.quote + '」\n\n' : '') + answerText(r),
      x: 550,
      y: 0,
      width: 432,
      height: 340
    },
    ...files.map((f, i) => ({
      id: uid(),
      type: 'file',
      file: f.path,
      x: (i % 2) * 550,
      y: 400 + Math.floor(i / 2) * 400,
      width: 432,
      height: 340
    }))
  ]
  const { quote, before, after } = root
  const edges = [
    {
      id: uid(),
      fromNode: from,
      fromSide: 'right',
      toNode: to,
      toSide: 'left',
      label: short(quote, 10),
      gitbrain: { version: 1, quote, before, after }
    }
  ]
  const file = await vault.create(path, JSON.stringify({ nodes, edges }, null, 2))
  await workspace.getLeaf('tab').openFile(file)
}
