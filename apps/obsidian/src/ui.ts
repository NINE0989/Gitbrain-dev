import { App, Modal, Notice, PluginSettingTab, Setting, setIcon } from 'obsidian'
import { complete, endpoint, type Model } from './model.ts'
import { example, type Answer } from './domain.ts'
import type GitBrain from './main.ts'

export function action(root: HTMLElement, label: string, fn: () => unknown, primary = false, icon = '') {
  const b = root.createEl('button', { cls: primary ? 'mod-cta' : '' })
  if (icon) setIcon(b.createSpan({ cls: 'gl-icon' }), icon)
  b.createSpan({ text: label })
  b.onclick = async (e) => {
    e.stopPropagation()
    if (b.disabled) return
    b.disabled = true
    try {
      await fn()
    } catch (e) {
      new Notice(e instanceof Error ? e.message : '操作没有完成，请重试。')
    } finally {
      b.disabled = false
    }
  }
  return b
}
export const foot = (p: HTMLElement, text: string) => p.createDiv({ cls: 'gl-foot', text })
export const tools = (p: HTMLElement) => p.createDiv({ cls: 'gb-actions' })

export class Preferences extends PluginSettingTab {
  owner: GitBrain
  constructor(g: GitBrain) {
    super(g.app, g)
    this.owner = g
  }
  hide() {
    this.containerEl.empty()
  }
  display() {
    const g = this.owner,
      p = this.containerEl
    p.empty()
    new Setting(p).setName('回答方式').setHeading()
    foot(p, g.model ? '当前模型 · ' + g.model.name : '当前使用离线示例，按划词匹配预写内容。')
    const draft = { url: g.model?.url ?? '', name: g.model?.name ?? '', key: '' }
    new Setting(p)
      .setName('完整接口地址')
      .setDesc('兼容 Chat Completions 的 HTTPS 地址，支持本机 HTTP。')
      .addText((t) =>
        t
          .setPlaceholder('https://…/v1/chat/completions')
          .setValue(draft.url)
          .onChange((v) => {
            draft.url = v.trim()
          })
      )
    new Setting(p).setName('模型名').addText((t) =>
      t.setValue(draft.name).onChange((v) => {
        draft.name = v.trim()
      })
    )
    new Setting(p)
      .setName('API Key')
      .setDesc('仅本次启用期间保存在内存。切回示例或重启后清除。')
      .addText((t) => {
        t.inputEl.type = 'password'
        t.inputEl.autocomplete = 'off'
        t.setPlaceholder(g.model?.key ? '修改配置时重新填写' : '')
          .setValue(draft.key)
          .onChange((v) => {
            draft.key = v.trim()
          })
      })
    foot(
      p,
      '追问发送选文和问题，可选附上原段。收束发送所选卡片正文、标题和要求。请先核对服务地址，调用可能产生费用。'
    )
    const bar = tools(p)
    action(bar, '切回离线示例', () => {
      g.model = undefined
      this.display()
    })
    action(
      bar,
      '本次使用此模型',
      () => {
        endpoint(draft)
        g.model = { ...draft }
        this.display()
      },
      true
    )
    new Setting(p).setName('阅读记录').setHeading()
    foot(p, '追问记录保存在当前库的插件目录。清空不会修改笔记和白板。')
    action(tools(p), '清空笔记追问记录', () => {
      const m = new Modal(g.app)
      m.setTitle('清空全部笔记追问记录？')
      action(
        tools(m.contentEl),
        '确认清空',
        async () => {
          g.rows = []
          await g.update()
          m.close()
        },
        true
      )
      m.open()
    })
  }
}

export class Dialog extends Modal {
  abort = new AbortController()
  constructor(app: App, title: string) {
    super(app)
    this.setTitle(title)
    this.modalEl.addClass('gb-dialog')
  }
  onClose() {
    this.abort.abort()
    this.contentEl.empty()
  }
  async generate(model: Model | undefined, question: string, materials: string, offline: () => string) {
    if (!model) return offline()
    const wait = foot(this.contentEl, '正在生成… 关闭窗口可停止请求。')
    try {
      return await complete(model, question, materials, this.abort.signal)
    } catch (e) {
      if (!this.abort.signal.aborted) throw e
      return ''
    } finally {
      wait.remove()
    }
  }
}
export function ask(
  g: GitBrain,
  quote: string,
  accept: (a: Answer) => unknown,
  canvas = false,
  context = ''
) {
  if (!quote || quote.length > 600) throw Error('请选择 1 至 600 字。')
  const m = new Dialog(g.app, canvas ? '向右追问' : '追问选文'),
    p = m.contentEl
  p.createDiv({ cls: 'gb-excerpt', text: quote })
  const model = g.model,
    [suggestion, answer] = example(quote)
  let extra: HTMLInputElement | undefined
  if (model && context) {
    const label = p.createEl('label', { cls: 'gb-context' })
    const toggle = (extra = label.createEl('input', { type: 'checkbox' }))
    label.createSpan({ text: '附上原段' })
    const preview = p.createDiv({ cls: 'gb-excerpt', text: context })
    preview.hidden = true
    toggle.onchange = () => {
      preview.hidden = !toggle.checked
    }
  }
  const input = p.createEl('textarea', { cls: 'gb-input' })
  input.value = model ? '' : suggestion
  input.placeholder = '你想进一步了解什么？'
  input.readOnly = !model
  foot(
    p,
    model
      ? '将上方所选材料和问题发送至 ' + endpoint(model).host + ' · ' + model.name
      : '离线示例 · 按选文匹配预写问答。可在插件设置里接入模型。'
  )
  const bar = tools(p)
  action(bar, '取消', () => m.close())
  const send = action(
    bar,
    model ? '发送问题' : '查看示例回答',
    async () => {
      const question = input.value.trim()
      if (!question) throw Error('请先写下问题。')
      input.readOnly = true
      try {
        const material = extra?.checked ? '选文：' + quote + '\n原段：' + context : quote
        if (extra) extra.disabled = true
        const text = await m.generate(model, question, material, () => answer)
        if (!text || m.abort.signal.aborted || g.dead) return
        await accept({ question, answer: text, mode: model ? model.name : '离线示例' })
        m.close()
      } finally {
        if (extra) extra.disabled = false
        input.readOnly = !model
      }
    },
    true,
    'arrow-up'
  )
  input.onkeydown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') send.click()
  }
  m.open()
  if (model) input.focus()
}
