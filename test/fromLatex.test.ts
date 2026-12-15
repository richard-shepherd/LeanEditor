import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { fromLatex, matchSpelling } from '../src/core/fromLatex.ts'
import { tokenize } from '../src/core/lexer.ts'
import { findPieces } from '../src/editor/pieces.ts'

describe('converts maths to Lean', () => {
  test.each([
    ['4n', '4 * n'],
    ['12ab^{2}', '12 * a * b ^ 2'],
    ['tt', 't * t'],
    ['1.5x', '1.5 * x'],
    ['\\frac12', '1 / 2'],
    ['x^25', 'x ^ 2 * 5'],
    ['\\frac{3w+1}{3}', '(3 * w + 1) / 3'],
    ['\\frac{ab}{cd}', 'a * b / (c * d)'],
    ['\\frac{1}{\\frac{a}{b}}', '1 / (a / b)'],
    ['\\frac{\\left(ab\\right)}{c}', '(a * b) / c'],
    ['x\\frac{a}{b}', 'x * (a / b)'],
    ['\\frac{a}{b}x', 'a / b * x'],
    ['-\\frac{a}{b}', '-(a / b)'],
    ['\\frac{-1}{3}', '-1 / 3'],
    ['\\frac{a}{b}^2', '(a / b) ^ 2'],
    ['x^{k+1}', 'x ^ (k + 1)'],
    ['x^{2k}', 'x ^ (2 * k)'],
    ['x^{-1}', 'x ^ -1'],
    ['x^{y^{z}}', 'x ^ y ^ z'],
    ['-x^2', '-x ^ 2'],
    ['--x', '- -x'],
    ['a-b', 'a - b'],
    ['a+-b', 'a + -b'],
    ['2\\left(-1\\right)', '2 * (-1)'],
    ['\\left(a+b\\right)\\left(a-b\\right)^2', '(a + b) * (a - b) ^ 2'],
    ['a\\left(b+c\\right)', 'a * (b + c)'],
    ['f\\,x', 'f x'],
    ['f\\,x\\,y\\cdot z', 'f x y * z'],
    ['f\\,x^2', 'f (x ^ 2)'],
    ['f\\,\\left(x\\right)^2', 'f ((x) ^ 2)'],
    ['\\left(f\\,x\\right)^2', '(f x) ^ 2'],
    ['2\\,x\\,y', '2 * x y'],
    ['\\frac{f\\,x}{2}', 'f x / 2'],
    ['a\\,+\\,b', 'a + b'],
    ['\\mathrm{hx\\_1}+x_1', 'hx_1 + x₁'],
    ["x_{1}'", "x₁'"],
    ["x'^2", "x' ^ 2"],
    ['x^{\\prime}', "x'"],
    ['x^{\\prime2}', "x' ^ 2"],
    ['\\varepsilon\\delta', 'ε * δ'],
    ['\\_\\le a\\ne b', '_ ≤ a ≠ b'],
  ])('%s', (latex, lean) => expect(fromLatex(latex)).toBe(lean))
})

test('converts lines that are only part of an expression', () => {
  expect(fromLatex('x+')).toBe('x +')
  expect(fromLatex('\\left(x+\\right.')).toBe('(x +')
  expect(fromLatex('(')).toBe('(')
  expect(fromLatex('b)^2 =', '+')).toBe('b) ^ 2 =')
  expect(fromLatex('- \\: b', 'a')).toBe('- b')
  expect(fromLatex('-b', '+')).toBe('-b')
  expect(fromLatex('\\frac{a}{b}', '*')).toBe('(a / b)')
  expect(fromLatex('')).toBe('')
})

test.each(['\\frac{1}{}', 'x^{}', '\\frac{\\placeholder{}}{2}', '\\sqrt{x}', '\\frac{(a}{b)}', 'x!', 'x_n', '|x|', '+^2'])(
  'unsupported: %s',
  (latex) => expect(() => fromLatex(latex)).toThrow(),
)

const dir = new URL('./fixtures/', import.meta.url)
test.each(readdirSync(dir).filter((f) => f.endsWith('.lean')))('every line of maths survives: %s', (file) => {
  const text = readFileSync(new URL(encodeURIComponent(file), dir), 'utf8').replace(/\r\n/g, '\n')
  const words = (s: string) => tokenize(s).map((t) => t.text).join(' ')
  const different: string[] = []
  for (const { from, to, latex, expression } of findPieces(text)) {
    const source = text.slice(from, to)
    const previous = tokenize(text.slice(expression, from)).at(-1)?.text
    // `2 * -1` is drawn with brackets, so it gets them in Lean too.
    const result = matchSpelling(fromLatex(latex, previous), source).replace(/\* \((-\d+)\)/g, (all, n) =>
      source.includes(`* ${n}`) ? `* ${n}` : all,
    )
    if (words(result) !== words(source)) different.push(`${source}  →  ${result}`)
  }
  expect(different).toEqual([])
})
