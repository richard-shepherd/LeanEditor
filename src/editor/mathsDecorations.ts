import { RangeSetBuilder, StateField, type Text } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { findMathRanges } from '../core/scanner.ts'
import { toLatexLines } from '../core/toLatex.ts'
import { renderMaths } from '../ui/maths.ts'

class MathsWidget extends WidgetType {
  private readonly latex: string

  constructor(latex: string) {
    super()
    this.latex = latex
  }

  override eq(other: MathsWidget) {
    return other.latex === this.latex
  }

  override toDOM() {
    const el = renderMaths(this.latex, 'span')
    el.classList.toggle('tall', this.latex.includes('\\frac'))
    return el
  }
}

/**
 * Replaces each maths range with its rendered form. A range over several lines gets one widget
 * per line, so the file keeps its line breaks and indentation.
 */
function decorate(doc: Text): DecorationSet {
  const text = doc.toString()
  const builder = new RangeSetBuilder<Decoration>()
  for (const { start, end, expr } of findMathRanges(text)) {
    const lines = expr && toLatexLines(expr, text)
    if (!lines) continue
    let lineStart = start
    for (const latex of lines) {
      const line = doc.lineAt(lineStart)
      const source = text.slice(lineStart, Math.min(line.to, end))
      const from = lineStart + source.length - source.trimStart().length
      const to = lineStart + source.trimEnd().length
      if (from < to) builder.add(from, to, Decoration.replace({ widget: new MathsWidget(latex) }))
      lineStart = line.to + 1
    }
  }
  return builder.finish()
}

export const mathsDecorations = StateField.define<DecorationSet>({
  create: (state) => decorate(state.doc),
  update: (decorations, tr) => (tr.docChanged ? decorate(tr.newDoc) : decorations),
  provide: (field) => EditorView.decorations.from(field),
})
