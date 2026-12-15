import { expect, test } from 'vitest'
import { findPieces } from '../src/editor/pieces.ts'

test('gives one piece per line, grouped by expression', () => {
  const text = ['example {a b : ℝ} (h : a = 2) : a ^ 2 =', '    (', '      a * 2 )   := by rw [h]', ''].join('\n')
  const pieces = findPieces(text)
  expect(pieces.map((p) => text.slice(p.from, p.to))).toEqual(['a = 2', 'a ^ 2 =', '(', 'a * 2 )'])
  const [hypothesis, ...goal] = pieces
  expect(new Set(goal.map((p) => p.expression))).toEqual(new Set([goal[0]!.from]))
  expect(hypothesis!.expression).not.toBe(goal[0]!.expression)
})
