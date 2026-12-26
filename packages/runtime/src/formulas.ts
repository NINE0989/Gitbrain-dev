// Protect delimiters and TeX operators before Markdown consumes escapes, underscores
// or brackets. The editor stores original, editable text, never KaTeX-generated DOM.
export const math = /(?<!\\)(?:\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([^\n]+?\\\)|\$(?![\s$])(?:\\.|[^$\n\\])+?(?<!\s)\$(?!\d))/g

export function formulas(text:string) {
  const found = [...text.matchAll(math)].map(match=>{
    const raw=match[0]
    const inline=raw.startsWith('$') && !raw.startsWith('$$')
    const n=inline ? 1 : 2
    return {index:match.index,raw,tex:raw.slice(n,-n).trim(),block:raw.startsWith('$$') || raw.startsWith('\\[')}
  })
  if (found.length) return found
  // Older drafts lost the backslashes around \[...\] and \(...\).
  // Recover unambiguous mathematical runs for display, without rewriting the draft.
  const block = /^\[\s*\n([\s\S]+?)\n\s*\]$/.exec(text.trim())
  if (block && /\\[a-z]+|[=_^]/i.test(block[1]!))
    return [{index:0,raw:text,tex:block[1]!.trim(),block:true}]
  if (/^[a-zA-Z][^一-鿿\n]*=\s*.*\\(?:prod|sum|frac|int)(?![a-zA-Z])/.test(text))
    return [{index:0,raw:text,tex:text,block:true}]
  return [...text.matchAll(/\(([^()\n]*\\(?:phi|epsilon|alpha|beta|theta|dots|sigma|mu|lambda|pi|frac|sqrt)(?![a-zA-Z])[^()\n]*)\)/g)]
    .map(m=>({index:m.index,raw:m[0],tex:m[1]!,block:false}))
}
