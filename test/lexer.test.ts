import { expect, test } from 'vitest'
import { nameAt } from '../src/core/lexer.ts'

test('nameAt finds the whole name a position is in or at either end of', () => {
  const text = 'exact Nat.succ_le.mpr h₁'
  expect(nameAt(text, 8)).toEqual({ from: 6, to: 21 })
  expect(nameAt(text, 6)).toEqual({ from: 6, to: 21 })
  expect(nameAt(text, 21)).toEqual({ from: 6, to: 21 })
  expect(nameAt(text, 23)).toEqual({ from: 22, to: 24 })
  expect(nameAt('a + b', 2)).toBeUndefined()
})
