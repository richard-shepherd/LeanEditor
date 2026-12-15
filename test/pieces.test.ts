import { expect, test } from 'vitest'
import { findPieces, sourceLines } from '../src/editor/pieces.ts'

test('gives one piece per line, grouped by expression', () => {
  const text = ['example {a b : ℝ} (h : a = 2) : a ^ 2 =', '    (', '      a * 2 )   := by rw [h]', ''].join('\n')
  const pieces = findPieces(text)
  expect(pieces.map((p) => text.slice(p.from, p.to))).toEqual(['a = 2', 'a ^ 2 =', '(', 'a * 2 )'])
  const [hypothesis, ...goal] = pieces
  expect(new Set(goal.map((p) => p.expression))).toEqual(new Set([goal[0]!.from]))
  expect(hypothesis!.expression).not.toBe(goal[0]!.expression)
})

test('drops the indentation that the lines of an expression share', () => {
  const show = (text: string, start: number) =>
    sourceLines(text, start, text.length).map(({ from, to }) => text.slice(from, to))
  expect(show('    a =\n      b +\n\n        c', 4)).toEqual(['a =', '  b +', '', '    c'])
  expect(show('    (h : a =\n      b)', 9)).toEqual(['a =', 'b)'])
})
