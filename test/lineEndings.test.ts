import { expect, test } from 'vitest'
import { normalise, withLineEndings } from '../src/editor/lineEndings.ts'

test.each([
  ['unchanged', 'a\r\nb\n', 'a\nb\n', 'a\r\nb\n'],
  ['LF', 'a\nb\n', 'a\nx\ny\nb\n', 'a\nx\ny\nb\n'],
  ['CRLF, with new lines', 'a\r\nb\r\n', 'a\nx\ny\nb\n', 'a\r\nx\r\ny\r\nb\r\n'],
  ['mixed, keeping each line as it was', 'a\nb\r\nc\nd\r\n', 'a\nB\nC\nd\n', 'a\nB\r\nC\nd\r\n'],
  ['lines removed', 'a\r\nb\r\nc\r\n', 'a\nc\n', 'a\r\nc\r\n'],
  ['no line break at the end', 'a\r\nb', 'a\nb\nc', 'a\r\nb\r\nc'],
  ['emptied', 'a\r\nb', '', ''],
  ['was empty', '', 'a\nb', 'a\nb'],
  ['a byte order mark', '﻿a\r\n', '﻿b\n', '﻿b\r\n'],
])('%s', (_name, original, edited, expected) => {
  expect(withLineEndings(original, edited)).toBe(expected)
  expect(normalise(expected)).toBe(edited)
})
