import { commentAt } from '../core/commentMaths.ts'
import { UnsupportedError, parseWithChains } from '../core/parser.ts'
import { findMathRanges } from '../core/scanner.ts'
import { toLatex } from '../core/toLatex.ts'
import { withoutBackticks, type Piece } from './pieces.ts'
import { findSlot } from './slot.ts'

/**
 * Where to enter maths when the user asks to, with `from` to `to` selected, or the cursor there if
 * they're the same. Gives null if the selection can't be maths, because it's on several lines.
 */
export function findNewMaths(text: string, from: number, to: number): Piece | null {
  const comment = commentAt(text, from)
  if (from === to && !comment) {
    const expression = findSlot(text, from, 'x') ?? findSlot(text, from, '_')
    if (expression !== null) return { from, to, latex: '', expression }
    // Maths that isn't drawn because it isn't valid Lean, such as `3x`.
    const range = findMathRanges(text).find((r) => r.start <= from && from <= r.end)
    if (range) {
      from = range.start
      to = range.end
    }
  }
  while (from < to && /\s/.test(text[from]!)) from++
  while (from < to && /\s/.test(text[to - 1]!)) to--
  // With just the inside of some backticks selected, they'd otherwise be doubled.
  if (comment && from < to && text[from] !== '`' && text[from - 1] === '`' && text[to] === '`') {
    from--
    to++
  }
  const source = text.slice(from, to)
  if (source.includes('\n')) return null
  return { from, to, latex: textToLatex(withoutBackticks(source)), expression: from, place: comment ? 'comment' : 'code', ...(from < to && { isConversion: true }) }
}

/** Reads maths typed as text. It may be Lean, or written more freely, as in `a^2+3ab<=0` or `a=b=c`. */
export function textToLatex(text: string): string {
  try {
    return toLatex(parseWithChains(text))
  } catch (e) {
    if (!(e instanceof UnsupportedError)) throw e
  }
  return text
    .replace(/\^\s*\(([^()]*)\)/g, '^{$1}')
    .replace(/\^\s*(\d+|\p{L})/gu, '^{$1}')
    .replace(/(?<=[\p{L}\p{N}])_(\w+)/gu, '_{$1}')
    .replace(/(?<![\p{L}\p{N}])_/gu, '\\_')
    .replaceAll('<=', '\\le ')
    .replaceAll('>=', '\\ge ')
    .replaceAll('!=', '\\ne ')
    .replace(/[*·]/g, '\\cdot ')
}
