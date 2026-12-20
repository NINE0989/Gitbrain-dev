import { MarkdownView, Modal, Notice, Plugin } from 'obsidian'
import { pack } from '@gitbrain/bridge'
import { propose, select } from '@gitbrain/core'
import { editorDocument } from './editor.ts'

export default class GitBrain extends Plugin {
  onload() {
    this.addCommand({
      id: 'copy-selection',
      name: '复制摘录到 GitBrain',
      editorCallback: async (editor, view) => {
        try {
          const text = editor.getSelection()
          const title = view.file?.basename || 'Obsidian'
          await navigator.clipboard.writeText(pack({version:1,text,title}))
          new Notice('已复制选文和笔记标题，请在 GitBrain 中粘贴并确认。')
        } catch {new Notice('请选取 1 至 32000 个字符，并允许写入剪贴板。')}
      }
    })
    this.addCommand({
      id: 'review-selection',
      name: '审阅选区改稿',
      editorCallback: editor => {
        const host = editorDocument(editor, () => {
          const view = this.app.workspace.getActiveViewOfType(MarkdownView)
          return view?.editor === editor ? view.file?.path : undefined
        })
        try {
          const target = select(host.read(), editor.posToOffset(editor.getCursor('from')),
            editor.posToOffset(editor.getCursor('to')))
          const modal = new Modal(this.app)
          modal.setTitle('审阅选区改稿')
          const body = modal.contentEl
          body.createEl('h4', { text: '原文' })
          body.createEl('pre', { text: target.original })
          body.createEl('h4', { text: '替换为（手动编辑）' })
          const input = body.createEl('textarea')
          input.rows = 6
          input.cols = 42
          input.value = target.original
          const actions = body.createDiv({ cls: 'modal-button-container' })
          actions.createEl('button', { text: '取消' }).onclick = () => modal.close()
          const apply = actions.createEl('button', { text: '确认写入', cls: 'mod-cta' })
          apply.onclick = async () => {
            apply.disabled = true
            try {
              if (!input.value.trim()) throw new Error('请填写替换内容。')
              await host.commit(propose(target, input.value))
              modal.close()
            } catch (error) {
              new Notice(String(error))
              apply.disabled = false
            }
          }
          modal.open()
        } catch (error) {
          new Notice(String(error))
        }
      }
    })
  }
}
