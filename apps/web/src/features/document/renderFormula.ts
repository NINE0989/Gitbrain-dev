import katex from 'katex'
import 'katex/dist/katex.min.css'

// The editable widget and read-only quotes share the same TeX options and fallback.
export function renderFormula(span:HTMLElement,tex:string,raw:string,block:boolean) {
  span.classList.remove('math-invalid')
  try {
    katex.render(tex,span,{displayMode:block,throwOnError:true,trust:false,strict:'ignore',maxExpand:600,maxSize:30})
    return true
  } catch {
    span.textContent=raw
    span.classList.add('math-invalid')
    return false
  }
}
