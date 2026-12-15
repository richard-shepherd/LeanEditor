import { expect, test } from 'vitest'
import { minimalChange } from '../src/editor/minimalChange.ts'

test.each([
  ['abc', 'abc', null],
  ['abc', 'aXc', { from: 1, to: 2, insert: 'X' }],
  ['aa', 'aaa', { from: 2, to: 2, insert: 'a' }],
  ['aaa', 'aa', { from: 2, to: 3, insert: '' }],
  ['', 'x', { from: 0, to: 0, insert: 'x' }],
])('%j to %j', (before, after, expected) => expect(minimalChange(before, after)).toEqual(expected))
