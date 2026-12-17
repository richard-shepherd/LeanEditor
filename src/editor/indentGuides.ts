/** Faint vertical lines that show the indentation, as in VS Code. */
import type { Text } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'

/** Lean's indentation is in steps of 2. */
const STEP = 2

/**
 * How many guides each line has: one for each step of indentation to the left of its text. Guides
 * carry on through a blank line if the lines on both sides of it have them.
 */
export function countGuides(lines: string[]): number[] {
  const own = lines.map((line) => Math.ceil(/^ */.exec(line)![0].length / STEP))
  const isBlank = lines.map((line) => line.trim() === '')
  /** The guides of the nearest line with text, looking back from each line. */
  const nearest = (counts: number[], blank: boolean[]) => {
    let last = 0
    return counts.map((count, i) => (blank[i] ? last : (last = count)))
  }
  const above = nearest(own, isBlank)
  const below = nearest(own.toReversed(), isBlank.toReversed()).reverse()
  // A blank line may have spaces of its own, such as a new line that's about to be typed on.
  return own.map((count, i) => (isBlank[i] ? Math.max(count, Math.min(above[i]!, below[i]!)) : count))
}

const guides = (count: number) =>
  Decoration.line({
    attributes: {
      style: `background: ${Array.from({ length: count }, (_, i) => `linear-gradient(var(--guide), var(--guide)) calc(var(--line-start) + ${i * STEP}ch) 0 / 1px 100% no-repeat`).join(', ')}`,
    },
  })

const draw = (doc: Text) =>
  Decoration.set(countGuides(doc.toJSON()).flatMap((count, i) => (count ? [guides(count).range(doc.line(i + 1).from)] : [])))

export const indentGuides = EditorView.decorations.compute(['doc'], (state) => draw(state.doc))
