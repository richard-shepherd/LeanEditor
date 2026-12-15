import { convertLatexToMarkup } from 'mathlive'
import 'mathlive/fonts.css'
import 'mathlive/static.css'

/** Draws LaTeX, with numbers and names marked up so that they can be coloured. */
export function renderMaths(latex: string, tag: 'span' | 'div'): HTMLElement {
  const el = document.createElement(tag)
  el.className = 'maths'
  el.innerHTML = convertLatexToMarkup(latex, { defaultMode: 'math' })
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent!.trim()
    const parent = walker.currentNode.parentElement!
    if (/^[\d.]+$/.test(text)) parent.classList.add('lean-constant')
    else if (/^\p{L}/u.test(text)) parent.classList.add('lean-variable')
  }
  return el
}
