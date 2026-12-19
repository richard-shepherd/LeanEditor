import { tokenize } from './lexer.ts'
import { UnsupportedError, parseExpr } from './parser.ts'
import type { Expr } from './tree.ts'

/** Math in a comment. The positions include the backticks around it. */
export interface CommentMath {
  start: number
  end: number
  expr: Expr
}

/**
 * Finds the math in comments. It's written as Lean between backticks, which is also how Mathlib
 * marks code in comments, so anything else in backticks is left as it is.
 */
export function findCommentMath(text: string): CommentMath[] {
  const comments: { start: number; end: number }[] = []
  tokenize(text, comments)
  return comments.flatMap(({ start, end }) =>
    [...text.slice(start, end).matchAll(/(?<!`)`([^`\n]+)`(?!`)/g)].flatMap((match) => {
      const expr = tryParse(match[1]!)
      const from = start + match.index
      return expr && isMath(expr) ? [{ start: from, end: from + match[0].length, expr }] : []
    }),
  )
}

/** The comment that has `pos` inside it, if there is one. */
export function commentAt(text: string, pos: number): { start: number; end: number } | undefined {
  const comments: { start: number; end: number }[] = []
  tokenize(text, comments)
  return comments.find(({ start, end }) => {
    const isLine = text.startsWith('--', start)
    const isClosed = !isLine && text.slice(start + 2, end).endsWith('-/')
    return start + 2 <= pos && pos <= (isClosed ? end - 2 : end)
  })
}

function tryParse(lean: string): Expr | null {
  try {
    return parseExpr(lean, { partial: true })
  } catch (e) {
    if (e instanceof UnsupportedError) return null
    throw e
  }
}

/**
 * Whether it's more than the name of a tactic, lemma or hypothesis, such as `simp` or `sq_nonneg a`.
 * An operator with a side missing, as in `≤ 1`, counts.
 */
function isMath(e: Expr): boolean {
  if (e.kind === 'name') return /^\p{L}[₀-₉]*'*$/u.test(e.text)
  if (e.kind === 'app') return isMath(e.fn)
  return e.kind !== 'hole'
}
