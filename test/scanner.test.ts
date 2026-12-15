import { expect, test } from 'vitest'
import { findMathRanges } from '../src/core/scanner.ts'

/** Each range as `kind: source`, marked with `!` if it couldn't be parsed. */
const scan = (text: string) =>
  findMathRanges(text).map((r) => `${r.expr ? '' : '!'}${r.kind}: ${text.slice(r.start, r.end)}`)

test('hypotheses and goal; names and variable types are left out', () => {
  expect(scan('example {a b : ℝ} (hx: a>0) [Field K] (_h1 : 0 < b) : a * b > 0 := by simp [hx]')).toEqual([
    'hypothesis: a>0',
    'hypothesis: 0 < b',
    'goal: a * b > 0',
  ])
})

test('named theorem with a colon on its own line', () => {
  expect(scan('theorem foo.bar {n : ℕ}\n    :\n    n = n :=\n  rfl')).toEqual(['goal: n = n'])
})

test('have: typed, untyped, anonymous, and followed by calc', () => {
  expect(scan('have h : a = b := c')).toEqual(['have: a = b'])
  expect(scan('have : a = b := c')).toEqual(['have: a = b'])
  expect(scan('have h :=\n  by calc\n    a = b := c\n    _ = d := e')).toEqual(['calc: a = b', 'calc: _ = d'])
  expect(scan('have h : a ≤ 2 := calc\n  a = 1 := c\n  _ ≤ 2 := e')).toEqual(['have: a ≤ 2', 'calc: a = 1', 'calc: _ ≤ 2'])
})

test('have without := does not run on into the next tactic', () => {
  expect(scan('  have h : a = b\n  linarith\n  have g : c = d := e')).toEqual(['have: a = b', 'have: c = d'])
})

test('calc starting with a bare term', () => {
  expect(scan('calc a + 1\n  _ = b := c')).toEqual(['calc: a + 1', 'calc: _ = b'])
})

test('multi-line steps and comments between steps', () => {
  expect(scan('calc\n  a =\n    (\n      b\n    )\n    := by ring -- = x\n  --\n  -- note := 1\n  _ = c := d')).toEqual([
    'calc: a =\n    (\n      b\n    )',
    'calc: _ = c',
  ])
})

test('comments and strings are not scanned', () => {
  expect(scan('/-- example : a = b := /- nested -/ calc c = d := -/\n-- have h : a = b := c\n#eval "have h : a = b := c"')).toEqual([])
})

test('unsupported maths is reported but not parsed', () => {
  expect(scan('example (h : |x| < 1) : a = 1 ∧ b = 2 := by simp')).toEqual(['!hypothesis: |x| < 1', '!goal: a = 1 ∧ b = 2'])
})

test('CRLF gives the same ranges as LF', () => {
  const text = 'example\n    (h : a = b)\n    : a = c :=\n  calc\n    a = b := h\n    _ = c := d'
  const crlf = text.replaceAll('\n', '\r\n')
  expect(scan(crlf)).toEqual(scan(text))
})

test('unfinished input does not crash', () => {
  for (const text of ['example (', 'example (h :', 'have', 'have h :', 'calc', 'calc (', '/- a', '"a', 'example : a = )'])
    expect(() => scan(text)).not.toThrow()
})
