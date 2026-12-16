import { describe, expect, test } from 'vitest'
import { editComment } from '../src/editor/comments.ts'

/** Presses keys one at a time, starting from text with `|` for the cursor. */
function press(marked: string, keys: string[]): string {
  let pos = marked.indexOf('|')
  let text = marked.replace('|', '')
  for (const key of keys) {
    const edit = editComment(text, pos, key)
    if (edit) {
      text = text.slice(0, edit.from) + edit.insert + text.slice(edit.to)
      pos = edit.cursor
    } else if (key === 'Backspace') {
      text = text.slice(0, pos - 1) + text.slice(pos)
      pos--
    } else {
      const typed = key === 'Enter' ? '\n' : key
      text = text.slice(0, pos) + typed + text.slice(pos)
      pos += typed.length
    }
  }
  return `${text.slice(0, pos)}|${text.slice(pos)}`
}

describe('closes block comments', () => {
  test.each([
    ['|', [...'/-'], '/-|-/'],
    ['|', [...'/--'], '/--|-/'],
    ['|', [...'/-! Hi '], '/-! Hi |-/'],
    ['  |', [...'/--', 'Enter', ...'a^2'], '  /--\n  a^2|\n  -/'],
    ['|\nexample', [...'/-- a -/'], '/-- a -/|\nexample'],
    ['|', [...'/-', 'Backspace'], '/|'],
    ['/-- a | -/', [...'/-'], '/-- a /-| -/'], // already in a comment
    ['-- |', [...'/-'], '-- /-|'],
    ['/-- a\n|-/', ['Enter'], '/-- a\n\n|-/'],
    ['x |', [...'- 1'], 'x - 1|'],
  ])('%j, %j', (start, keys, expected) => expect(press(start, keys)).toBe(expected))
})
