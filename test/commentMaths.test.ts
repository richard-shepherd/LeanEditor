import { describe, expect, test } from 'vitest'
import { commentAt, findCommentMaths } from '../src/core/commentMaths.ts'
import { namesInComment } from '../src/core/scope.ts'
import { convertEdit } from '../src/editor/convertEdit.ts'
import { findNewMaths, textToLatex } from '../src/editor/newMaths.ts'
import { findPieces } from '../src/editor/pieces.ts'

const found = (text: string) => findCommentMaths(text).map(({ start, end }) => text.slice(start, end))

test('finds maths in backticks, in any kind of comment', () => {
  const text = '/-- For `a`, `a ^ 2 = 0`.\n`b/2`-/\n-- `x₁ ∧ p`\nexample : a = 1 := foo -- so `f x`'
  expect(found(text)).toEqual(['`a`', '`a ^ 2 = 0`', '`b/2`', '`x₁ ∧ p`', '`f x`'])
})

test('a chain is drawn, in comments and in code, though Lean would not allow it in code', () => {
  const text = '-- a) `m = 5 - 1 = 4`, `0 < a / 2 ≤ b`, `(a = b) = c`\nexample {m : ℝ} : m = 5 = 4 := foo'
  expect(findPieces(text).map((p) => p.latex)).toEqual([
    'm = 5 - 1 = 4',
    '0 < \\frac{a}{2} \\le b',
    '\\left(a = b\\right) = c',
    'm = 5 = 4',
  ])
  const piece = findPieces(text)[0]!
  expect(convertEdit(text, piece, piece.to, '3m=3\\cdot4=12')).toMatchObject({ lean: '`3 * m = 3 * 4 = 12`', isFinished: true })
})

test.each(['`simp`', '`h1`', '`rw [h]`', '`sq_nonneg a`', '`_`', '`` a ``', '```a```', 'a^2', '`a ^ 2\n= 0`', '`3x`'])(
  'leaves alone: %j',
  (text) => expect(found(`/- ${text} -/`)).toEqual([]),
)

test('backticks in code are not maths', () => expect(found('example := `a')).toEqual([]))

test.each([
  ['-- a|', true],
  ['|-- a', false],
  ['-- a\n|', false],
  ['/-|-/', true],
  ['/- a -/|', false],
  ['/- a |', true],
])('commentAt %j: %s', (marked, expected) => {
  expect(commentAt(marked.replace('|', ''), marked.indexOf('|')) !== undefined).toBe(expected)
})

test('names come from the statement after the comment, or from the proof it is in', () => {
  const text = 'example {c : ℝ} : c = 1 := foo\n/-- X -/\nexample {a b : ℝ} : a = b := by\n  have hq : a = 1 := foo\n  -- Y\n'
  expect([...namesInComment(text, text.indexOf('X'), 'p * a').keys()].sort()).toEqual(['a', 'b', 'p'])
  expect([...namesInComment(text, text.indexOf('Y'), '').keys()].sort()).toEqual(['a', 'b', 'hq'])
})

test('editing maths in a comment keeps it in backticks', () => {
  const text = '/-- So `a*b=0`. -/\nexample {a b : ℝ} : a = b := foo'
  const piece = findPieces(text)[0]!
  const edit = (latex: string) => convertEdit(text, piece, piece.to, latex)
  expect(edit('ab=0').text).toBe(text)
  expect(edit('3ab=0')).toMatchObject({ lean: '`3 * a * b = 0`', isFinished: true })
  expect(edit('a=').isFinished).toBe(false)
  expect(edit('')).toMatchObject({ lean: '', text: text.replace('`a*b=0`', '') })
})

describe('maths that is asked for', () => {
  /** `[…]` marks the selection, or `|` the cursor. */
  const ask = (marked: string) => {
    const from = marked.search(/[[|]/)
    const text = marked.replace(/[[\]|]/g, '')
    const piece = findNewMaths(text, from, marked.includes('[') ? marked.indexOf(']') - 1 : from)
    return piece && [piece.place ?? 'usual', text.slice(piece.from, piece.to)]
  }
  test.each([
    ['-- so |', ['comment', '']],
    ['-- so [a^2=0]', ['comment', 'a^2=0']],
    ['-- so [a^2=0 ]is', ['comment', 'a^2=0']],
    ['-- so `[3x]`', ['comment', '`3x`']],
    ['example : |', ['usual', '']],
    ['example : 3x| = 2 := foo', ['code', '3x = 2']],
    ['example : a = b := by\n  nlinarith (|)', ['code', '']],
    ['example : a = b := by\n  nlinarith ([a - b])', ['code', 'a - b']],
    ['-- [a\n-- b]', null],
  ])('%j', (marked, expected) => expect(ask(marked)).toEqual(expected))

  test.each([
    ['a ^ 2 / 2', '\\frac{a^{2}}{2}'],
    ['a = b / 2 = c', 'a = \\frac{b}{2} = c'],
    ['3x^2y<=x^(n+1)', '3x^{2}y\\le x^{n+1}'],
    ['x^10y', 'x^{10}y'],
    ['_ = 3h_pos', '\\_ = 3h_{pos}'],
  ])('textToLatex %s', (text, latex) => expect(textToLatex(text)).toBe(latex))
})
