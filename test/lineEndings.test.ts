import { expect, test } from 'vitest'
import { normalise } from '../src/editor/lineEndings.ts'

test('every line ending becomes \\n', () => {
  expect(normalise('a\r\nb\rc\nd\r\n')).toBe('a\nb\nc\nd\n')
})
