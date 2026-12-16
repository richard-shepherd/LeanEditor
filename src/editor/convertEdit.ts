import { fromLatex, matchSpelling } from '../core/fromLatex.ts'
import { tokenize } from '../core/lexer.ts'
import { UnsupportedError } from '../core/parser.ts'
import { findMathRanges } from '../core/scanner.ts'
import { namesFor } from '../core/scope.ts'
import { toLatexLines } from '../core/toLatex.ts'
import type { Piece } from './pieces.ts'

export interface ConvertedEdit {
  /** The Lean for the edited piece, or null if there's no Lean version of what was entered. */
  lean: string | null
  /** The whole file with the edit made. */
  text: string
  /** Why the expression isn't finished, or null if it's fine. */
  problem: string | null
}

const words = (text: string) => tokenize(text).map((t) => t.text).join(' ')

/**
 * Works out what the file becomes when `piece` is changed to `latex`. `end` is where the piece's
 * whole expression ends. A line needn't make sense by itself, only as part of the expression.
 */
export function convertEdit(text: string, piece: Piece, end: number, latex: string): ConvertedEdit {
  const source = text.slice(piece.from, piece.to)
  const previous = tokenize(text.slice(piece.expression, piece.from)).at(-1)?.text
  let lean: string
  try {
    lean = matchSpelling(fromLatex(latex, previous, namesFor(text, piece.expression, end)), source)
  } catch (e) {
    if (e instanceof UnsupportedError) return { lean: null, text, problem: e.message }
    throw e
  }
  if (!lean) return { lean: null, text, problem: 'nothing entered' }
  // Keeps the user's spacing if only that would change.
  if (words(lean) === words(source)) lean = source
  const newText = text.slice(0, piece.from) + lean + text.slice(piece.to)
  return { lean, text: newText, problem: findProblem(newText, piece.expression, end + lean.length - source.length) }
}

function findProblem(text: string, start: number, end: number): string | null {
  const range = findMathRanges(text).find((r) => r.start === start)
  if (!range) return 'not a complete statement'
  if (!range.expr) return range.problem ?? 'not understood'
  // For example, an extra `)` would end a hypothesis early.
  if (range.end !== end) return 'unmatched bracket'
  return toLatexLines(range.expr, text) ? null : 'line break in the middle of a fraction or exponent'
}
