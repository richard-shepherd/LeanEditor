import { expect, test } from 'vitest'
import { offsetsIn } from '../vscode/src/positions.ts'

test('turns lines and characters into offsets', () => {
  const offsetOf = offsetsIn('ab\ncde\n')
  expect(offsetOf({ line: 0, character: 1 })).toBe(1)
  expect(offsetOf({ line: 1, character: 0 })).toBe(3)
  expect(offsetOf({ line: 1, character: 3 })).toBe(6)
  expect(offsetOf({ line: 2, character: 0 })).toBe(7)
})

test('keeps positions within their line, and the text', () => {
  const offsetOf = offsetsIn('ab\ncde')
  expect(offsetOf({ line: 0, character: 10 })).toBe(2)
  expect(offsetOf({ line: 5, character: 0 })).toBe(6)
})

test('counts characters as VS Code does, in UTF-16', () => {
  expect(offsetsIn('𝓝 x')({ line: 0, character: 3 })).toBe(3)
})
