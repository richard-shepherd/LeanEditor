import { describe, expect, test } from 'vitest'
import { namesInFile } from '../src/core/scope.ts'
import { searchAsLean } from '../src/editor/searchAsLean.ts'

const FILE = `example {x y : ℝ} (h : x = 2) : x = 1 := by
  sorry

theorem t (n : ℕ) : n = n := rfl
`

describe('MN in a search, as Lean', () => {
  test.each([
    ['n^2', 'n ^ 2'],
    ['x^2/4', 'x ^ 2 / 4'],
    ['2n', '2 * n'],
    ['x^2 <= 4', 'x ^ 2 ≤ 4'],
    ['(3x)^2', '(3 * x) ^ 2'],
    ['xy^2', 'x * y ^ 2'],
  ])('%s is %s', (search, lean) => expect(searchAsLean(search, FILE)).toBe(lean))

  test.each(['n ^ 2', '2 * x', 'x = 2'])('%s is already Lean, so is left as it is', (search) =>
    expect(searchAsLean(search, FILE)).toBeNull())

  test.each(['by ring', 'h1', 'ring_nf', 'Nat.succ_le', 'xy'])('%s is not math, so is left as it is', (search) =>
    expect(searchAsLean(search, FILE)).toBeNull())

  test('letters that are not all variables are one name', () => expect(searchAsLean('3ab', FILE)).toBe('3 * ab'))
  test('math with no Lean version is left as it is', () => expect(searchAsLean('^2 +', FILE)).toBeNull())
})

test('the names in a whole file, from every statement, numbers first', () => {
  const names = namesInFile(`${FILE}example (n : ℕ → ℕ) (h : n 0 = 0) : True := trivial\n`)
  expect([...names].sort()).toEqual([['h', 'proof'], ['n', 'value'], ['x', 'value'], ['y', 'value']])
})
