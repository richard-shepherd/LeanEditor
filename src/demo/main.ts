/** M1 demo: lists every maths range in a file, as Lean source and rendered. */
import { convertLatexToMarkup } from 'mathlive'
import 'mathlive/fonts.css'
import 'mathlive/static.css'
import { findMathRanges, type MathRange } from '../core/scanner.ts'
import { toLatex } from '../core/toLatex.ts'
import './style.css'

interface SourceFile {
  name: string
  text: string
}

const fixtures = import.meta.glob<string>('../../test/fixtures/*.lean', {
  query: '?raw',
  import: 'default',
  eager: true,
})

function element(tag: string, className: string, text = ''): HTMLElement {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = text
  return el
}

/** The file given on the command line, if there is one. */
async function openedFile(): Promise<SourceFile | null> {
  const response = await fetch('/api/file')
  if (response.status === 204) return null
  if (!response.ok) throw new Error(`Could not read the file: ${await response.text()}`)
  return response.json()
}

function row(text: string, range: MathRange): HTMLElement {
  const el = element('div', `row ${range.kind}`)
  const line = text.slice(0, range.start).split('\n').length
  el.append(element('span', 'line', String(line)))
  el.append(element('code', 'source', text.slice(range.start, range.end)))
  if (range.expr) {
    const maths = element('div', 'maths')
    maths.innerHTML = convertLatexToMarkup(toLatex(range.expr), { defaultMode: 'math' })
    el.append(maths)
  } else {
    el.append(element('div', 'problem', `Left as text: ${range.problem}`))
  }
  return el
}

function show({ name, text }: SourceFile) {
  const ranges = findMathRanges(text)
  const rendered = ranges.filter((r) => r.expr).length
  document.querySelector('#summary')!.textContent = `${name}: ${rendered} of ${ranges.length} expressions rendered`
  document.querySelector('#expressions')!.replaceChildren(...ranges.map((range) => row(text, range)))
}

async function start() {
  const files = Object.entries(fixtures).map(([path, text]) => ({ name: path.split('/').at(-1)!, text }))
  const opened = await openedFile()
  if (opened) files.unshift(opened)
  for (const file of files) {
    const button = element('button', '', file.name)
    button.addEventListener('click', () => {
      document.querySelector('#files [aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
      button.setAttribute('aria-pressed', 'true')
      show(file)
    })
    document.querySelector('#files')!.append(button)
  }
  document.querySelector<HTMLElement>('#files button')?.click()
}

start().catch((e: unknown) => {
  document.querySelector('#summary')!.textContent = String(e)
})
