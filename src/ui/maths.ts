import { convertLatexToMarkup } from 'mathlive'
import 'mathlive/fonts.css'
import 'mathlive/static.css'

/**
 * The size of exponents and subscripts, which MathLive sets to 70%, and the font for variables, which it makes italic.
 * A maths field needs its own copy, as the page's styles don't reach inside it.
 */
export const lookStyle = new CSSStyleSheet()
lookStyle.replaceSync(
  `.ML__msubsup > .ML__vlist-t > .ML__vlist-r > .ML__vlist > span > [style*='font-size: 70%'] { font-size: var(--maths-exponents, 70%) !important; }
  .ML__mathit { font-family: var(--maths-letters, KaTeX_Math); font-style: var(--maths-slant, italic); }`,
)
document.adoptedStyleSheets.push(lookStyle)

/** Draws LaTeX, with numbers and names marked up so that they can be coloured. */
export function renderMaths(latex: string, tag: 'span' | 'div'): HTMLElement {
  const el = document.createElement(tag)
  el.className = 'maths'
  // By default `∧` and `∨` are spaced more tightly than the `=` signs on either side.
  const spaced = latex.replace(/\\(?:land|lor)(?![a-zA-Z])/g, '\\;$&\\;')
  el.innerHTML = convertLatexToMarkup(spaced, { defaultMode: 'math' })
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent!.trim()
    const parent = walker.currentNode.parentElement!
    if (/^[\d.]+$/.test(text)) parent.classList.add('lean-constant')
    else if (/^\p{L}/u.test(text)) parent.classList.add('lean-variable')
  }
  return el
}
