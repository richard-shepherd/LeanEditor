import { expect, test } from 'vitest'
import { countGuides } from '../src/editor/indentGuides.ts'

test('one guide for each step of indentation', () => {
  expect(countGuides(['example', '    (h : x = 1) := by', '  calc', '   x', '      _ = 1'])).toEqual([0, 2, 1, 2, 3])
})

test('guides carry on through blank lines, but not past the end of a proof', () => {
  expect(countGuides(['  a', '', '', '    b'])).toEqual([1, 1, 1, 2])
  expect(countGuides(['    a', '', 'example'])).toEqual([2, 0, 0])
  expect(countGuides(['    a', ''])).toEqual([2, 0])
})

test('a new line with only spaces shows its own guides', () => {
  expect(countGuides(['  a', '    ', 'example'])).toEqual([1, 2, 0])
})
