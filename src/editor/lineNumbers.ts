/**
 * Line numbers, shown as VS Code's `editor.lineNumbers` setting can show them: on, off, relative to the
 * cursor's line, or every 10th line. The cursor's line is marked, so it can have its own colour.
 */
import type { EditorState } from '@codemirror/state'
import { EditorView, GutterMarker, gutter, type ViewUpdate } from '@codemirror/view'
import type { LineNumbersLook } from './host.ts'

export type LineNumbersShown = LineNumbersLook['show']

/** The line the cursor is on, counted from 1. */
const cursorLine = (state: EditorState) => state.doc.lineAt(state.selection.main.head).number

/**
 * What the gutter shows next to `line` when the cursor is on `cursor`, as VS Code shows it: in `relative`, the
 * distance from the cursor's line, which shows its own number; in `interval`, line 1, every 10th line and the
 * cursor's line.
 */
export function lineNumberText(shown: LineNumbersShown, line: number, cursor: number): string {
  if (shown === 'off') return ''
  if (shown === 'relative' && line !== cursor) return String(Math.abs(line - cursor))
  if (shown === 'interval' && line !== cursor && line !== 1 && line % 10 !== 0) return ''
  return String(line)
}

class NumberMarker extends GutterMarker {
  readonly text: string
  readonly isCursorLine: boolean
  constructor(text: string, isCursorLine: boolean) {
    super()
    this.text = text
    this.isCursorLine = isCursorLine
    this.elementClass = isCursorLine ? 'cm-cursorLineNumber' : ''
  }
  override eq(other: GutterMarker) {
    return other instanceof NumberMarker && other.text === this.text && other.isCursorLine === this.isCursorLine
  }
  override toDOM() {
    return document.createTextNode(this.text)
  }
}

/** The widest number the gutter may show, so its width doesn't change as the cursor moves. */
function spacerFor(lines: number) {
  let widest = 9
  while (widest < lines) widest = widest * 10 + 9
  return new NumberMarker(String(widest), false)
}

/**
 * The gutter for `shown`, with CodeMirror's `cm-lineNumbers` class, so it's styled as its own would be. With
 * none, the editor gets the `cm-noLineNumbers` class instead, which drops the gutter's edge and brings the text in.
 */
export function lineNumbers(shown: LineNumbersShown) {
  if (shown === 'off') return EditorView.editorAttributes.of({ class: 'cm-noLineNumbers' })
  return gutter({
    class: 'cm-lineNumbers',
    lineMarker(view, line) {
      const number = view.state.doc.lineAt(line.from).number
      const cursor = cursorLine(view.state)
      return new NumberMarker(lineNumberText(shown, number, cursor), number === cursor)
    },
    lineMarkerChange: (update: ViewUpdate) => update.docChanged || cursorLine(update.startState) !== cursorLine(update.state),
    initialSpacer: (view) => spacerFor(view.state.doc.lines),
    updateSpacer: (spacer, update) => {
      const next = spacerFor(update.state.doc.lines)
      return (spacer as NumberMarker).text === next.text ? spacer : next
    },
  })
}

/** Sets the line numbers' size and colours, for the whole page, as a style sheet. */
export function setLineNumbersStyle({ size, colour, cursorColour }: LineNumbersLook) {
  let sheet = document.getElementById('line-numbers-look')
  if (!sheet) {
    sheet = document.createElement('style')
    sheet.id = 'line-numbers-look'
    document.head.append(sheet)
  }
  // Colours come from settings, so they're kept to what can't break out of the rule.
  const clean = (value: string) => value.replace(/[;{}<>]/g, '').trim()
  const rules = [`--line-number-size: ${Number.isFinite(size) && size > 0 ? size : 0.85};`]
  if (colour && clean(colour)) rules.push(`--line-number-colour: ${clean(colour)};`)
  if (cursorColour && clean(cursorColour)) rules.push(`--line-number-cursor-colour: ${clean(cursorColour)};`)
  sheet.textContent = `:root { ${rules.join(' ')} }`
}
