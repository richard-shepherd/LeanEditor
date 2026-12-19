import { expect, test } from 'vitest'
import { cursorText, goToLineTarget, offsetsIn } from '../vscode/src/positions.ts'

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

test('the cursor for the status bar', () => {
  expect(cursorText({ line: 4, character: 11 }, 0)).toBe('Ln 5, Col 12')
  expect(cursorText({ line: 0, character: 0 }, 7)).toBe('Ln 1, Col 1 (7 selected)')
  // An open math field: the columns its Lean covers.
  const math = { from: { line: 3, character: 8 }, to: { line: 3, character: 21 } }
  expect(cursorText(math.to, 0, math)).toBe('Ln 4, Col 9–21')
  const empty = { from: { line: 3, character: 8 }, to: { line: 3, character: 8 } }
  expect(cursorText(empty.to, 0, empty)).toBe('Ln 4, Col 9')
})

test('where Go to Line goes', () => {
  const lengths = [10, 4, 0]
  expect(goToLineTarget('2', lengths)).toEqual({ line: 1, character: 0 })
  expect(goToLineTarget('1:5', lengths)).toEqual({ line: 0, character: 4 })
  expect(goToLineTarget(' 1, 5 ', lengths)).toEqual({ line: 0, character: 4 })
  // Kept within the file.
  expect(goToLineTarget('2:99', lengths)).toEqual({ line: 1, character: 4 })
  expect(goToLineTarget('99', lengths)).toEqual({ line: 2, character: 0 })
  expect(goToLineTarget('0', lengths)).toEqual({ line: 0, character: 0 })
  expect(goToLineTarget('', lengths)).toBeUndefined()
  expect(goToLineTarget('x', lengths)).toBeUndefined()
})
