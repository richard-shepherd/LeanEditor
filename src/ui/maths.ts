import { convertLatexToMarkup } from 'mathlive'
import 'mathlive/fonts.css'
import 'mathlive/static.css'

export function renderMaths(latex: string, tag: 'span' | 'div'): HTMLElement {
  const el = document.createElement(tag)
  el.className = 'maths'
  el.innerHTML = convertLatexToMarkup(latex, { defaultMode: 'math' })
  return el
}
