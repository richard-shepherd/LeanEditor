import { fromLatex, matchSpelling } from '../core/fromLatex.ts'
import { tokenize } from '../core/lexer.ts'
import { UnsupportedError, parseExpr } from '../core/parser.ts'
import { findMathRanges } from '../core/scanner.ts'
import { namesFor, namesInComment, type Names } from '../core/scope.ts'
import { toLatexLines } from '../core/toLatex.ts'
import type { Expr } from '../core/tree.ts'
import { withoutBackticks, type Piece } from './pieces.ts'

export interface ConvertedEdit {
  /** The new text of the edited piece, including any backticks, or null if there's no Lean version of what was entered. */
  lean: string | null
  /** The whole file with the edit made. */
  text: string
  /** Why the expression isn't finished, or null if it's fine. */
  problem: string | null
}

const words = (text: string) => tokenize(text).map((t) => t.text).join(' ')

/** The names that can be used in a piece whose expression ends at `end`. */
export function namesForPiece(text: string, piece: Piece, end: number): Names {
  return piece.place === 'comment'
    ? namesInComment(text, piece.from, withoutBackticks(text.slice(piece.from, piece.to)))
    : namesFor(text, piece.expression, end)
}

/**
 * Works out what the file becomes when `piece` is changed to `latex`. `end` is where the piece's
 * whole expression ends. A line needn't make sense by itself, only as part of the expression.
 */
export function convertEdit(text: string, piece: Piece, end: number, latex: string): ConvertedEdit {
  const { place } = piece
  const original = text.slice(piece.from, piece.to)
  const source = place === 'comment' ? withoutBackticks(original) : original
  const previous = tokenize(text.slice(piece.expression, piece.from)).at(-1)?.text
  let lean: string
  try {
    lean = matchSpelling(fromLatex(latex, previous, namesForPiece(text, piece, end)), source)
  } catch (e) {
    if (e instanceof UnsupportedError) return { lean: null, text, problem: e.message }
    throw e
  }
  // Keeps the user's spacing if only that would change.
  if (!piece.isConversion && words(lean) === words(source)) lean = source
  const own = lean
  if (place === 'comment' && lean) lean = `\`${lean}\``
  const newText = text.slice(0, piece.from) + lean + text.slice(piece.to)
  if (place) return { lean, text: newText, problem: own ? parse(own).problem : null }
  const newEnd = end + lean.length - original.length
  // Leaving a box empty deletes it.
  const isDeleted = newText.slice(piece.expression, newEnd).trim() === ''
  return { lean, text: newText, problem: isDeleted ? null : findProblem(newText, piece.expression, newEnd) }
}

function parse(lean: string): { expr: Expr; problem: null } | { expr: null; problem: string } {
  try {
    return { expr: parseExpr(lean), problem: null }
  } catch (e) {
    if (e instanceof UnsupportedError) return { expr: null, problem: e.message }
    throw e
  }
}

function findProblem(text: string, start: number, end: number): string | null {
  const range = findMathRanges(text, 'all').find((r) => r.start === start)
  const own = text.slice(start, end)
  // This doesn't include what follows, which may not have been typed yet, such as `:=`.
  const { expr, problem } = parse(own)
  // For example, an extra `)` would end a hypothesis early.
  if (!expr) return range?.expr ? 'unmatched bracket' : problem
  const isStatement = expr.kind === 'relation' || expr.kind === 'logic' || expr.kind === 'app' || expr.kind === 'paren'
  if (range?.kind !== 'calc' && !isStatement) return 'not a complete statement'
  return toLatexLines(expr, own) ? null : 'line break in the middle of a fraction or exponent'
}
