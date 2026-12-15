import { findMathRanges } from '../core/scanner.ts'
import { toLatexLines } from '../core/toLatex.ts'

/** The part of a maths expression that lies on one line. Drawn, and edited, as a unit. */
export interface Piece {
  from: number
  to: number
  latex: string
  /** Where the whole expression starts. Pieces of the same expression share this. */
  expression: number
}

/**
 * Splits each maths range into one piece per line, so the file keeps its line breaks and
 * indentation. Ranges that can't be drawn are left out.
 */
export function findPieces(text: string): Piece[] {
  const pieces: Piece[] = []
  for (const { start, end, expr } of findMathRanges(text)) {
    const lines = expr && toLatexLines(expr, text)
    if (!lines) continue
    let lineStart = start
    for (const latex of lines) {
      const newline = text.indexOf('\n', lineStart)
      const lineEnd = newline < 0 ? text.length : newline
      const source = text.slice(lineStart, Math.min(lineEnd, end))
      const from = lineStart + source.length - source.trimStart().length
      const to = lineStart + source.trimEnd().length
      if (from < to) pieces.push({ from, to, latex, expression: start })
      lineStart = lineEnd + 1
    }
  }
  return pieces
}
