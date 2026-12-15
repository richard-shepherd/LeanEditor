import { UnsupportedError } from './parser.ts'
import { PREC } from './tree.ts'

/**
 * Converts one line of maths, as LaTeX from a MathLive field, to Lean.
 *
 * The line may be only part of an expression, such as `a +` or `(`, so this doesn't build a tree.
 * It works from left to right, adding `*` between neighbours, and brackets where the 2-D layout
 * did the grouping. These have to be the brackets that toLatex leaves out.
 *
 * `previous` is the Lean token before the line, if the expression started on an earlier one.
 * Throws UnsupportedError for anything that has no Lean version yet, including empty boxes.
 */
export function fromLatex(latex: string, previous?: string): string {
  // Digits are separate tokens, because `\frac12` is a half.
  return new Line(latex.match(/\\[a-zA-Z]+|\\[^]|\s+|[^]/gu) ?? [], previous).read().text
}

/** Writes relations the way `source` does, so that editing `a <= b` doesn't turn it into `a ≤ b`. */
export function matchSpelling(lean: string, source: string): string {
  if (source.includes('<=') && !source.includes('≤')) lean = lean.replaceAll('≤', '<=')
  if (source.includes('>=') && !source.includes('≥')) lean = lean.replaceAll('≥', '>=')
  return lean
}

const OPERATORS: Record<string, string> = {
  '+': '+',
  '-': '-',
  '−': '-',
  '*': '*',
  '\\cdot': '*',
  '\\times': '*',
  '\\ast': '*',
  '/': '/',
  '\\div': '/',
}

const RELATIONS: Record<string, string> = {
  '=': '=',
  '\\ne': '≠',
  '\\neq': '≠',
  '≠': '≠',
  '<': '<',
  '\\lt': '<',
  '>': '>',
  '\\gt': '>',
  '\\le': '≤',
  '\\leq': '≤',
  '\\leqslant': '≤',
  '≤': '≤',
  '\\ge': '≥',
  '\\geq': '≥',
  '\\geqslant': '≥',
  '≥': '≥',
}

const LETTERS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
  theta: 'θ', vartheta: 'θ', iota: 'ι', kappa: 'κ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
  sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Xi: 'Ξ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', reals: 'ℝ', naturals: 'ℕ', integers: 'ℤ', rationals: 'ℚ', complexes: 'ℂ',
}

const NAME_COMMANDS = new Set(['\\mathrm', '\\operatorname', '\\mathit', '\\mathbb'])
/** Spacing that has no meaning. `\,` isn't here: it separates a function from its arguments. */
const SPACES = new Set(['\\:', '\;', '\\!', '\\ ', '~', '\\quad'])

interface Lean {
  text: string
  /** How tightly the text holds together, as in precOf. */
  prec: number
}

const bracketed = ({ text, prec }: Lean, minPrec: number) => (prec < minPrec ? `(${text})` : text)

class Line {
  private readonly tokens: string[]
  private pos = 0
  private text = ''
  private prec: number = PREC.atom
  /** What came just before: a complete operand, a minus sign, or some other operator (if any). */
  private last: string
  /** Whether a `\,` here would separate a function from its argument. */
  private callable = false
  private space = false
  /** Open brackets: where they are in `text`, and whether they hold a function's argument. */
  private readonly open: { at: number; isArgument: boolean }[] = []
  private isBalanced = true

  constructor(tokens: string[], previous = '') {
    this.tokens = tokens
    this.last = /[\p{L}\p{N}_')]$/u.test(previous) ? 'operand' : previous
  }

  read(): Lean {
    while (this.pos < this.tokens.length) this.item(this.tokens[this.pos++]!)
    return { text: this.text.trimEnd(), prec: this.prec }
  }

  private item(token: string) {
    if (token === '\\,') this.space = true
    else if (/^\s/.test(token) || SPACES.has(token)) return
    else if (token === '{') {
      this.pos--
      this.tokens.splice(this.pos, 0, ...this.argument())
    } else if (token === '\\left' || token === '\\right') {
      if (this.peek() === '.') this.pos++
    } else if (token === '(' || token === '\\lparen') this.openBracket()
    else if (token === ')' || token === '\\rparen') this.closeBracket()
    else if (token === '\\frac' || token === '\\dfrac' || token === '\\tfrac') {
      const top = this.box()
      const bottom = this.box()
      const fraction = { text: `${bracketed(top, PREC.mul)} / ${bracketed(bottom, PREC.mul + 1)}`, prec: PREC.mul }
      this.operand(this.withPower(fraction))
    } else if (token in OPERATORS) this.operator(OPERATORS[token]!)
    else if (token in RELATIONS) this.operator(RELATIONS[token]!)
    else if (/^\d$/.test(token)) {
      let text = token
      while (/^\d$/.test(this.peek() ?? '') || (this.peek() === '.' && /^\d$/.test(this.tokens[this.pos + 1] ?? ''))) {
        text += this.tokens[this.pos++]
      }
      this.operand(this.withPower({ text, prec: PREC.atom }))
    } else if (token === '\\_') this.operand({ text: '_', prec: PREC.atom })
    else this.name(token)
  }

  private name(token: string) {
    let text: string
    if (NAME_COMMANDS.has(token)) {
      text = this.argument().join('').replaceAll('\\_', '_')
      if (token === '\\mathbb') text = LETTERS[text] ?? ''
    } else if (token === '\\placeholder') throw new UnsupportedError('empty box')
    else text = token.startsWith('\\') ? (LETTERS[token.slice(1)] ?? '') : token
    if (!/^[\p{L}_][\p{L}\p{N}_'.]*$/u.test(text)) throw new UnsupportedError(`no Lean version of '${token}' yet`)

    // Subscripts and primes are part of the name. MathLive may write a prime as a superscript.
    this.skipSpaces()
    if (this.peek() === '_') {
      this.pos++
      const digits = this.argument().join('')
      if (!digits) throw new UnsupportedError('empty box')
      if (!/^\d+$/.test(digits)) throw new UnsupportedError('only numbers can be subscripts')
      text += digits.replace(/\d/g, (d) => String.fromCharCode(0x2080 + Number(d)))
    }
    const power = this.power()
    if (power?.length === 0) throw new UnsupportedError('empty box')
    while (power?.[0] === '\\prime' || power?.[0] === '\\doubleprime') {
      text += power.shift() === '\\prime' ? "'" : "''"
      while (power[0]?.trim() === '') power.shift()
    }
    while (this.peek() === "'") {
      this.pos++
      text += "'"
    }
    const name = { text, prec: PREC.atom }
    if (power?.length) this.operand(raise(name, power))
    else {
      this.operand(this.withPower(name))
      this.callable ||= this.text.endsWith(text)
    }
  }

  private peek = (): string | undefined => this.tokens[this.pos]

  private skipSpaces() {
    while (this.peek()?.trim() === '') this.pos++
  }

  /** The contents of the next `{…}`, or the next token if there aren't any braces. */
  private argument(): string[] {
    this.skipSpaces()
    const start = this.pos
    let depth = 0
    do {
      const token = this.tokens[this.pos++]
      if (token === undefined) throw new UnsupportedError('empty box')
      if (token === '{') depth++
      else if (token === '}') depth--
    } while (depth > 0)
    return this.tokens[start] === '{' ? this.tokens.slice(start + 1, this.pos - 1) : [this.tokens[start]!]
  }

  private box = (): Lean => convertBox(this.argument())

  /** The contents of a superscript, if there's one next. */
  private power(): string[] | null {
    this.skipSpaces()
    if (this.peek() !== '^') return null
    this.pos++
    return this.argument()
  }

  private withPower(base: Lean): Lean {
    const power = this.power()
    return power ? raise(base, power) : base
  }

  private lower(prec: number) {
    if (this.open.length === 0) this.prec = Math.min(this.prec, prec)
  }

  /** Deals with whatever is needed before an operand. Returns whether it's a function's argument. */
  private beforeOperand(): boolean {
    const isArgument = this.last === 'operand' && this.callable && this.space
    this.space = false
    // At the start of a line, an operand that follows another is left for the parser to judge.
    if (this.last === 'operand' && this.text) {
      if (isArgument) {
        this.text += ' '
        this.lower(PREC.app)
      } else this.operator('*')
    }
    return isArgument
  }

  private operand(value: Lean) {
    const isArgument = this.beforeOperand()
    const minPrec = isArgument
      ? PREC.atom
      : this.last === '*' || this.last === '/'
        ? PREC.mul + 1
        : this.last === 'negative'
          ? PREC.neg
          : 0
    this.lower(value.prec < minPrec ? PREC.atom : value.prec)
    this.text += bracketed(value, minPrec)
    this.last = 'operand'
    this.callable = isArgument
  }

  private operator(symbol: string) {
    this.space = false
    this.callable = false
    if (symbol === '-' && this.last !== 'operand') {
      // `--` would start a comment.
      this.text += this.text.endsWith('-') ? ' -' : '-'
      this.lower(PREC.neg)
      this.last = 'negative'
      return
    }
    const before = this.text.trimEnd()
    this.text = `${before}${before ? ' ' : ''}${symbol} `
    this.lower(symbol === '+' || symbol === '-' ? PREC.add : symbol === '*' || symbol === '/' ? PREC.mul : PREC.relation)
    this.last = symbol
  }

  private openBracket() {
    const isArgument = this.beforeOperand()
    this.open.push({ at: this.text.length, isArgument })
    this.text += '('
    this.last = '('
    this.callable = false
  }

  private closeBracket() {
    const opening = this.open.pop()
    if (!opening) this.isBalanced = false
    this.text = `${this.text.trimEnd()})`
    this.last = 'operand'
    this.space = false
    this.callable = opening?.isArgument ?? false
    const power = this.power()
    if (!power) return
    const exponent = ` ^ ${exponentText(power)}`
    if (opening?.isArgument) {
      // Otherwise `f (x) ^ 2` would be the square of f x.
      this.text = `${this.text.slice(0, opening.at)}(${this.text.slice(opening.at)}${exponent})`
    } else {
      this.text += exponent
      this.lower(PREC.pow)
    }
  }

  /** For the parts of a fraction and for exponents, which can't be left unfinished. */
  readBox(): Lean {
    const result = this.read()
    if (!result.text) throw new UnsupportedError('empty box')
    if (!this.isBalanced || this.open.length > 0) throw new UnsupportedError('unmatched bracket')
    return result
  }
}

const convertBox = (tokens: string[]): Lean => new Line([...tokens]).readBox()

const exponentText = (tokens: string[]) => bracketed(convertBox(tokens), PREC.pow)

const raise = (base: Lean, power: string[]): Lean => ({
  text: `${bracketed(base, PREC.pow + 1)} ^ ${exponentText(power)}`,
  prec: PREC.pow,
})
