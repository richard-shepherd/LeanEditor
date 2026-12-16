import { PREC, binaryPrec, logicPrec, precOf, type Expr } from './tree.ts'

/** Prints a tree as Lean in Mathlib style, adding brackets only where precedence needs them. */
export function toLean(e: Expr): string {
  switch (e.kind) {
    case 'num':
    case 'name':
      return e.text
    case 'hole':
      return '_'
    case 'paren':
      return `(${toLean(e.body)})`
    case 'neg': {
      const arg = bracketed(e.arg, PREC.neg)
      // `--` would start a comment.
      return arg.startsWith('-') ? `- ${arg}` : `-${arg}`
    }
    case 'binary': {
      const prec = binaryPrec(e.op)
      return `${bracketed(e.left, prec.left)} ${e.op} ${bracketed(e.right, prec.right)}`
    }
    case 'relation':
      return `${bracketed(e.left, PREC.relation + 1)} ${e.op} ${bracketed(e.right, PREC.relation + 1)}`
    case 'logic':
      return `${bracketed(e.left, logicPrec(e.op) + 1)} ${e.op} ${bracketed(e.right, logicPrec(e.op))}`
    case 'app':
      return [e.fn, ...e.args].map((part) => bracketed(part, PREC.atom)).join(' ')
  }
}

function bracketed(e: Expr, minPrec: number): string {
  return precOf(e) < minPrec ? `(${toLean(e)})` : toLean(e)
}
