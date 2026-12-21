import {TableKit} from '@tiptap/extension-table'
import {getSchema, type JSONContent} from '@tiptap/react'
import {MarkdownManager} from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import {parseMarkdown} from '../features/document/markdown.ts'

// dsh can name the conversation after the assistant's first heading.
// In a new topic the same line already lives in the editable title.
export function answerMarkdown(text:string,title:string) {
  const lead=/^(?:#{1,6}[ \t]+([^\n]+)|\*\*([^\n]+)\*\*)[ \t]*\r?\n(?:[ \t]*\r?\n)*/.exec(text)
  if(!lead || (lead[1]??lead[2])?.trim()!==title.trim()) return text
  const rest=text.slice(lead[0].length)
  return rest.trim()?rest:text
}

// Only for complete assistant answers with formatting requested. Clipboard
// packets and selected fragments always retain their literal text.
export function answerBody(text:string) {
  const extensions=[TableKit,StarterKit.configure({link:{openOnClick:false},underline:false})]
  const markdown=new MarkdownManager({extensions})
  const body=parseMarkdown({markdown},text)
  function validate(node:JSONContent) {
    for(const mark of node.marks??[]) if(mark.type==='link'){
      const url=new URL(mark.attrs?.href)
      if(!['https:','http:','mailto:','tel:'].includes(url.protocol) || url.username || url.password)
        throw Error('unsupported link')
    }
    node.content?.forEach(validate)
  }
  validate(body)
  const doc=getSchema(extensions).nodeFromJSON(body)
  doc.check()
  if(!doc.textContent.trim())throw Error('empty document')
  return body
}
