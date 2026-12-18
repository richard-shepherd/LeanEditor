import { StateField, type Text } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import { highlight } from '../core/highlight.ts'
import { LIMIT, checksLongLines, findLongLines } from './longLines.ts'
import { mathsState } from './maths.ts'

const colour = (doc: Text): DecorationSet =>
  Decoration.set(
    highlight(doc.toString()).map(({ kind, start, end }) =>
      Decoration.mark({ class: `lean-${kind}` }).range(start, end),
    ),
  )

/** Colours the Lean text around the maths. The colours themselves are in style.css. */
export const highlighting = StateField.define<DecorationSet>({
  create: (state) => colour(state.doc),
  update: (decorations, tr) => (tr.docChanged ? colour(tr.newDoc) : decorations),
  provide: (field) => EditorView.decorations.from(field),
})

/** Underlines the part of each line that's past the limit. */
export const longLines = [checksLongLines.of(true), EditorView.outerDecorations.compute(['doc', mathsState], (state) =>
  Decoration.set(
    findLongLines(state.doc.toString(), state.field(mathsState).pieces).map(({ from, to, length }) =>
      Decoration.mark({
        class: 'too-long',
        // Without this, maths that starts at the same place wouldn't be underlined.
        inclusive: true,
        attributes: { title: `This line is ${length} characters long in Lean. Mathlib's limit is ${LIMIT}.` },
      }).range(from, to),
    ),
  ),
)]
