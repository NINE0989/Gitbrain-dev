import {Provenance} from './provenance.ts'
import StarterKit from '@tiptap/starter-kit'
import {Markdown} from '@tiptap/markdown'
import {TableKit} from '@tiptap/extension-table'
import {DocumentImage} from '../media/images.ts'
import {LiveMarkdown} from './LiveMarkdown.ts'

// The manuscript, suggestions and the clean result all share this schema,
// the cursor decorations and the KaTeX renderer.
function extensions(fragment=false) {
  return [StarterKit.configure({
    trailingNode:fragment?false:{},
    heading:{levels:[1,2,3,4,5,6]},link:{openOnClick:false},underline:false
  }),Provenance,DocumentImage,TableKit.configure({table:{renderWrapper:true}}),Markdown,LiveMarkdown]
}
export const documentExtensions=extensions()
// A review can be a single heading. Do not append an editable spacer
// paragraph to the suggestion or classify that spacer as an insertion.
export const reviewExtensions=extensions(true)
