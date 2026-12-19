import { Conflict, resolveChange, type DocumentHost, type Snapshot } from '@gitbrain/core'
import type { Editor } from 'obsidian'

export type BufferEditor = Pick<Editor, 'getValue' | 'offsetToPos' | 'replaceRange'>

// Obsidian owns the open buffer. No asynchronous work between read and replaceRange.
export function editorDocument(editor: BufferEditor, activePath: () => string | undefined) {
  function read(): Snapshot {
    const id = activePath()
    if (!id) throw new Conflict()
    // No monotonic editor revision exposed here. Core also compares the full text.
    return { id, text: editor.getValue(), revision: 'buffer' }
  }
  const host: DocumentHost = {
    async commit(change) {
      const { start, end, replacement } = resolveChange(read(), change)
      editor.replaceRange(replacement, editor.offsetToPos(start), editor.offsetToPos(end))
      return read()
    }
  }
  return { ...host, read }
}
