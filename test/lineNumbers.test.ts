import { expect, test } from 'vitest'
import { lineNumberText } from '../src/editor/lineNumbers.ts'

const column = (shown: Parameters<typeof lineNumberText>[0], cursor: number, lines: number[]) =>
  lines.map((line) => lineNumberText(shown, line, cursor))

test('on shows every line, and off none', () => {
  expect(column('on', 2, [1, 2, 3])).toEqual(['1', '2', '3'])
  expect(column('off', 2, [1, 2, 3])).toEqual(['', '', ''])
})

test("relative shows the distance from the cursor's line, which has its own number", () => {
  expect(column('relative', 12, [10, 11, 12, 13, 15])).toEqual(['2', '1', '12', '1', '3'])
})

test("interval shows line 1, every 10th line and the cursor's line", () => {
  expect(column('interval', 13, [1, 2, 9, 10, 11, 13, 20])).toEqual(['1', '', '', '10', '', '13', '20'])
})
