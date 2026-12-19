/**
 * MN in a search: `n^2`, `2n` or `x^2 <= 4` typed in Find is also looked for as the Lean it stands for
 * (`n ^ 2`, `2 * n`, `x ^ 2 ≤ 4`), converted as typing in a math field would. Names count as variables
 * if they're declared anywhere in the file, as a search isn't in one place.
 */
import { convertAsciiMathToLatex } from 'mathlive'
import { fromLatex } from '../core/fromLatex.ts'
import { UnsupportedError } from '../core/parser.ts'
import { namesInFile } from '../core/scope.ts'

/** What only math has: an operator or relation, or a digit next to a letter, as in `2n`. */
const LOOKS_LIKE_MATH = /[\^*/+\-=<>≤≥≠]|\d\p{L}/u

/**
 * The Lean that `text`, read as MN, stands for, or null if it isn't math, has no Lean version, or is
 * already that Lean. Text that isn't math, such as `by ring`, is left alone.
 */
export function searchAsLean(text: string, file: string): string | null {
  if (!LOOKS_LIKE_MATH.test(text)) return null
  let lean: string
  try {
    lean = fromLatex(convertAsciiMathToLatex(text), undefined, namesInFile(file))
  } catch (e) {
    if (e instanceof UnsupportedError) return null
    throw e
  }
  return lean.trim() === '' || lean === text ? null : lean
}
