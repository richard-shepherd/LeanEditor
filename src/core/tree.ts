/**
 * The expression tree. It mirrors how Lean parses the text, and keeps the user's brackets as
 * `paren` nodes so that they survive a round trip.
 */

export type BinaryOp = '+' | '-' | '*' | '/' | '^'
/** Relations keep the spelling used in the source, so `<=` is not rewritten as `≤`. */
export type RelationOp = '=' | '≠' | '<' | '>' | '≤' | '≥' | '<=' | '>='

export type LogicOp = '∧' | '∨'

/** Offsets of the node in the source text. */
interface Span {
  start: number
  end: number
}

export type Expr = Span &
  (
    | { kind: 'num'; text: string }
    | { kind: 'name'; text: string }
    /** `_`, the carried-over left-hand side of a calc step. */
    | { kind: 'hole' }
    /** Nothing, where an operator at the start or end of math in a comment lacks a side, as in `≤ 1`. */
    | { kind: 'gap' }
    | { kind: 'paren'; body: Expr }
    | { kind: 'neg'; arg: Expr }
    | { kind: 'binary'; op: BinaryOp; left: Expr; right: Expr }
    | { kind: 'relation'; op: RelationOp; left: Expr; right: Expr }
    | { kind: 'logic'; op: LogicOp; left: Expr; right: Expr }
    | { kind: 'app'; fn: Expr; args: Expr[] }
  )

/** Lean's precedences. A left-grouping operator needs its right operand one level higher. */
export const PREC = { or: 30, and: 35, relation: 50, add: 65, mul: 70, neg: 75, pow: 75, app: 1022, atom: 1024 } as const

export function binaryPrec(op: BinaryOp): { self: number; left: number; right: number } {
  if (op === '^') return { self: PREC.pow, left: PREC.pow + 1, right: PREC.pow }
  const self = op === '+' || op === '-' ? PREC.add : PREC.mul
  return { self, left: self, right: self + 1 }
}

export const logicPrec = (op: LogicOp): number => (op === '∧' ? PREC.and : PREC.or)

/** How tightly an expression holds together, i.e. the highest level it can appear at unbracketed. */
export function precOf(e: Expr): number {
  switch (e.kind) {
    case 'num':
    case 'name':
    case 'hole':
    case 'gap':
    case 'paren':
      return PREC.atom
    case 'app':
      return PREC.app
    case 'neg':
      return PREC.neg
    case 'binary':
      return binaryPrec(e.op).self
    case 'relation':
      return PREC.relation
    case 'logic':
      return logicPrec(e.op)
  }
}
