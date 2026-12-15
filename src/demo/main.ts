/** Lists every maths range in a file, as Lean source and rendered. Useful for checking the core. */
import { findMathRanges, type MathRange } from '../core/scanner.ts'
import { toLatex } from '../core/toLatex.ts'
import { startFilePicker } from '../ui/files.ts'
import { renderMaths } from '../ui/maths.ts'
import '../ui/style.css'

function element(tag: string, className: string, text = ''): HTMLElement {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = text
  return el
}

function row(text: string, range: MathRange): HTMLElement {
  const el = element('div', `row ${range.kind}`)
  const line = text.slice(0, range.start).split('\n').length
  el.append(
    element('span', 'line', String(line)),
    element('code', 'source', text.slice(range.start, range.end)),
    range.expr ? renderMaths(toLatex(range.expr), 'div') : element('div', 'problem', `Left as text: ${range.problem}`),
  )
  return el
}

startFilePicker(({ name, text }) => {
  const ranges = findMathRanges(text)
  const rendered = ranges.filter((r) => r.expr).length
  document.querySelector('#summary')!.textContent = `${name}: ${rendered} of ${ranges.length} expressions rendered`
  document.querySelector('#expressions')!.replaceChildren(...ranges.map((range) => row(text, range)))
})
