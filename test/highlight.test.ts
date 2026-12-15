import { expect, test } from 'vitest'
import { highlight } from '../src/core/highlight.ts'

const marks = (text: string) => highlight(text).map((h) => `${h.kind}: ${text.slice(h.start, h.end)}`)

test('keywords, tactics, constants, comments and declared names', () => {
  expect(marks('example (h1 : x < 2) := by\n  -- note\n  have h : a = b := foo.mp h1\n  linarith only [h]')).toEqual([
    'keyword: example',
    'variable: h1',
    'constant: 2',
    'keyword: by',
    'comment: -- note',
    'keyword: have',
    'variable: h',
    'variable: h1',
    'tactic: linarith',
    'keyword: only',
    'variable: h',
  ])
})

test('names are forgotten at the next statement, and can shadow a tactic', () => {
  expect(marks('example {a ring : ℝ} := a\nexample := a')).toEqual([
    'keyword: example',
    'variable: a',
    'variable: ring',
    'keyword: ℝ',
    'variable: a',
    'keyword: example',
  ])
})

test('nested comments and strings', () => {
  expect(marks('/- a /- b -/ by -/ "by"')).toEqual(['comment: /- a /- b -/ by -/', 'string: "by"'])
})
