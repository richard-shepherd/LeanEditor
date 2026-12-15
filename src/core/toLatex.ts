import { PREC, binaryPrec, precOf, type Expr, type RelationOp } from './tree.ts'

const RELATION_LATEX: Record<RelationOp, string> = {
  '=': '=',
  '≠': '\\ne',
  '<': '<',
  '>': '>',
  '≤': '\\le',
  '<=': '\\le',
  '≥': '\\ge',
  '>=': '\\ge',
}

/** Renders a tree as WA-style LaTeX. */
export function toLatex(e: Expr): string {
  switch (e.kind) {
    case 'num':
      return e.text
    case 'name':
      return nameLatex(e.text)
    case 'hole':
      return '\\_'
    case 'paren':
      return brackets(toLatex(e.body))
    case 'neg':
      return `-${bracketed(e.arg, PREC.neg)}`
    case 'relation':
      return `${bracketed(e.left, PREC.relation + 1)} ${RELATION_LATEX[e.op]} ${bracketed(e.right, PREC.relation + 1)}`
    case 'app':
      return [e.fn, ...e.args].map((part) => bracketed(part, PREC.atom)).join('\\,')
    case 'binary': {
      const prec = binaryPrec(e.op)
      switch (e.op) {
        case '/':
          return `\\frac{${unwrapped(e.left, prec.left)}}{${unwrapped(e.right, prec.right)}}`
        case '^': {
          // Without brackets, (f x)² would be drawn like f applied to x².
          const base = e.left.kind === 'app' ? brackets(toLatex(e.left)) : bracketed(e.left, prec.left)
          return `${base}^{${unwrapped(e.right, prec.right)}}`
        }
        case '*':
          return product(e.left, e.right)
        default:
          return `${bracketed(e.left, prec.left)} ${e.op} ${bracketed(e.right, prec.right)}`
      }
    }
  }
}

function product(left: Expr, right: Expr): string {
  const l = bracketed(left, PREC.mul)
  // `2 * -1` must not look like 2 − 1.
  if (right.kind === 'neg') return `${l} \\cdot ${brackets(toLatex(right))}`
  const r = bracketed(right, PREC.mul + 1)
  return needsDot(left, right) ? `${l} \\cdot ${r}` : `${l} ${r}`
}

/** Whether two factors would be misread if simply written next to each other. */
function needsDot(left: Expr, right: Expr): boolean {
  let last = left
  while (last.kind === 'binary' && last.op === '*') last = last.right
  let first = right
  while (first.kind === 'binary') first = first.left
  return (
    first.kind === 'num' || // 4·3, not 43
    last.kind === 'app' || // f x · y, not f x y
    first.kind === 'app' ||
    isWord(last) || // hx · y, not hxy
    isWord(first) ||
    isSameVariable(last, first) // t · t, not tt
  )
}

/** Whether both are powers of one variable, as in t * t or n * n ^ 3. */
function isSameVariable(a: Expr, b: Expr): boolean {
  const base = (e: Expr) => (e.kind === 'binary' && e.op === '^' ? e.left : e)
  const [x, y] = [base(a), base(b)]
  return x.kind === 'name' && y.kind === 'name' && x.text === y.text
}

const isWord = (e: Expr) => e.kind === 'name' && !isSingleLetter(e.text)

/** One letter, optionally with subscript digits and primes: x, x₁, x'. */
const isSingleLetter = (name: string) => /^\p{L}[₀-₉]*'*$/u.test(name)

function nameLatex(name: string): string {
  if (!isSingleLetter(name)) return `\\mathrm{${name.replaceAll('_', '\\_')}}`
  const subscript = name.replace(/[^₀-₉]/g, '').replace(/./g, (d) => String(d.charCodeAt(0) - 0x2080))
  const [letter] = name
  const primes = name.replace(/[^']/g, '')
  return letter + (subscript && `_{${subscript}}`) + primes
}

const brackets = (latex: string) => `\\left(${latex}\\right)`

/** For a tree without `paren` nodes where its structure needs them (WA-style input gives these). */
function bracketed(e: Expr, minPrec: number): string {
  return precOf(e) < minPrec ? brackets(toLatex(e)) : toLatex(e)
}

/**
 * For the parts of a fraction and for exponents, where the 2-D layout does the grouping.
 * Brackets that Lean's syntax requires, as in `(a + b) / 2`, are dropped. Brackets the user
 * chose to add, as in `(a * b) / 2`, are still shown. So no information is lost: a missing
 * bracket is always one that toLean puts back.
 */
function unwrapped(e: Expr, minPrec: number): string {
  return toLatex(e.kind === 'paren' && precOf(e.body) < minPrec ? e.body : e)
}
