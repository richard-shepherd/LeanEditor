import { tokenize, type Token } from './lexer.ts'
import { PREC, binaryPrec, logicPrec, type BinaryOp, type Expr, type LogicOp, type RelationOp } from './tree.ts'

/** Thrown for anything outside the supported subset. Callers leave such text unrendered. */
export class UnsupportedError extends Error {}

/** Words that are never variable or function names. */
export const KEYWORDS = new Set(
  `at by calc do else example exact extends finally for forall from fun have if in instance let match
   mut nomatch obtain open return show sorry suffices then theorem lemma def abbrev Prop Type Sort
   termination_by try unless using where with`.split(/\s+/),
)

const RELATIONS = new Set<string>(['=', '≠', '<', '>', '≤', '≥', '<=', '>='] satisfies RelationOp[])
const BINARY = new Set<string>(['+', '-', '*', '/', '^'] satisfies BinaryOp[])

export const isRelation = (t: Token | undefined) => t?.kind === 'sym' && RELATIONS.has(t.text)

export function parseExpr(text: string): Expr {
  return parseTokens(tokenize(text))
}

/** Also accepts `a = b = c`, which isn't valid Lean, but is normal in maths written for people to read. */
export function parseWithChains(text: string): Expr {
  return parseTokens(tokenize(text), true)
}

/** Parses tokens as one complete expression. Node positions are the tokens' own offsets. */
export function parseTokens(tokens: Token[], allowChains = false): Expr {
  // Comments aren't part of the tree, so an expression containing one couldn't round-trip.
  if (tokens.some((t, i) => i > 0 && t.afterComment)) throw new UnsupportedError('comment inside expression')

  let pos = 0
  const isSym = (text: string) => tokens[pos]?.kind === 'sym' && tokens[pos]!.text === text

  const fail = (): never => {
    const t = tokens[pos]
    throw new UnsupportedError(t ? `unexpected '${t.text}'` : 'unexpected end of expression')
  }

  /** A number, name, `_` or bracketed expression; null if the next token doesn't start one. */
  function atom(): Expr | null {
    const t = tokens[pos]
    if (!t) return null
    const { start, end, text } = t
    if (t.kind === 'num') {
      pos++
      return { kind: 'num', text, start, end }
    }
    if (t.kind === 'ident' && !KEYWORDS.has(text)) {
      pos++
      return text === '_' ? { kind: 'hole', start, end } : { kind: 'name', text, start, end }
    }
    if (isSym('(')) {
      pos++
      const body = logic(0)
      if (!isSym(')')) fail()
      return { kind: 'paren', body, start, end: tokens[pos++]!.end }
    }
    return null
  }

  function application(): Expr {
    const fn = atom() ?? fail()
    const args: Expr[] = []
    for (let arg = atom(); arg; arg = atom()) args.push(arg)
    if (args.length === 0) return fn
    // `4 n` is an application as far as Lean's grammar goes, but it never means anything useful.
    if (fn.kind !== 'name') throw new UnsupportedError('only named functions can be applied')
    return { kind: 'app', fn, args, start: fn.start, end: args.at(-1)!.end }
  }

  /** Parses arithmetic whose operators all bind at least as tightly as `minPrec`. */
  function arithmetic(minPrec: number): Expr {
    let left: Expr
    if (isSym('-') && minPrec <= PREC.neg) {
      const { start } = tokens[pos++]!
      const arg = arithmetic(PREC.neg)
      left = { kind: 'neg', arg, start, end: arg.end }
    } else {
      left = application()
    }
    for (;;) {
      const t = tokens[pos]
      if (t?.kind !== 'sym' || !BINARY.has(t.text)) return left
      const op = t.text as BinaryOp
      const prec = binaryPrec(op)
      if (prec.self < minPrec) return left
      pos++
      const right = arithmetic(prec.right)
      left = { kind: 'binary', op, left, right, start: left.start, end: right.end }
    }
  }

  /** `a < b < c` is not valid Lean. If it's allowed, the relation on the left has no `paren` around it. */
  function relation(): Expr {
    let left = arithmetic(0)
    while (isRelation(tokens[pos]) && (allowChains || left.kind !== 'relation')) {
      const op = tokens[pos++]!.text as RelationOp
      const right = arithmetic(0)
      left = { kind: 'relation', op, left, right, start: left.start, end: right.end }
    }
    return left
  }

  /** `∧` and `∨` group to the right, and `∧` binds more tightly. */
  function logic(minPrec: number): Expr {
    let left = relation()
    while (isSym('∧') || isSym('∨')) {
      const op = tokens[pos]!.text as LogicOp
      if (logicPrec(op) < minPrec) break
      pos++
      const right = logic(logicPrec(op))
      left = { kind: 'logic', op, left, right, start: left.start, end: right.end }
    }
    return left
  }

  const result = logic(0)
  if (pos < tokens.length) fail()
  return result
}
