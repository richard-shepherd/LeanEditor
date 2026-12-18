/** Finds lines past Mathlib's limit of 100 characters, counted in the Lean rather than as drawn. */
import { Facet } from '@codemirror/state'
import type { Piece } from './pieces.ts'

export const LIMIT = 100

/** Whether the page checks for long lines itself. Not in VS Code, where Lean's linter does. */
export const checksLongLines = Facet.define<boolean, boolean>({ combine: (values) => values.some((v) => v) })

export interface LongLine {
  /** Where the line starts. */
  start: number
  /** What to underline. Maths that's partly past the limit is included from its start, as it's drawn as a unit. */
  from: number
  to: number
  length: number
}

export function findLongLines(text: string, pieces: Pick<Piece, 'from' | 'to'>[]): LongLine[] {
  const found: LongLine[] = []
  let start = 0
  for (const line of text.split('\n')) {
    const end = start + line.length
    // Like Lean, this counts a symbol such as 𝓝 as one character, though it's two in JavaScript.
    const characters = line.length > LIMIT ? [...line] : []
    // Mathlib makes the same exceptions, as these can't be split.
    if (characters.length > LIMIT && !line.startsWith('import ') && !/https?:/.test(line)) {
      const limit = start + characters.slice(0, LIMIT).join('').length
      const piece = pieces.find((p) => p.from < limit && limit < p.to)
      found.push({ start, from: piece?.from ?? limit, to: end, length: characters.length })
    }
    start = end + 1
  }
  return found
}
