import { ChangeSet, Text } from '@codemirror/state'
import { describe, expect, test } from 'vitest'
import { changesFrom, mapRange, shownRange } from '../src/editor/feedbackRanges.ts'

describe('changesFrom', () => {
  test("moves positions in the text Lean checked to the page's text", () => {
    const changes = changesFrom('have h : x = 1', 'have hx : x = 1')
    expect(changes.mapPos(9, 1)).toBe(10)
    expect(changes.mapPos(0, 1)).toBe(0)
  })

  test('changes nothing if the texts are the same', () => {
    expect(changesFrom('abc', 'abc').empty).toBe(true)
  })
})

describe('mapRange', () => {
  const insert = (at: number, text: string, length: number) => ChangeSet.of([{ from: at, insert: text }], length)

  test("doesn't grow when there's typing at either end", () => {
    expect(mapRange({ from: 2, to: 5 }, insert(2, 'xx', 10))).toEqual({ from: 4, to: 7 })
    expect(mapRange({ from: 2, to: 5 }, insert(5, 'xx', 10))).toEqual({ from: 2, to: 5 })
  })

  test('grows with typing inside it', () => {
    expect(mapRange({ from: 2, to: 5 }, insert(3, 'xx', 10))).toEqual({ from: 2, to: 7 })
  })

  test('shrinks to nothing when its text is deleted', () => {
    expect(mapRange({ from: 2, to: 5 }, ChangeSet.of([{ from: 1, to: 6 }], 10))).toEqual({ from: 1, to: 1 })
  })
})

describe('shownRange', () => {
  const doc = Text.of(['  simp at h', '', 'linarith'])

  test('keeps a range that has a length', () => {
    expect(shownRange(doc, { from: 2, to: 6 }, [])).toEqual({ from: 2, to: 6 })
  })

  test('gives a message with no length the word at it', () => {
    expect(shownRange(doc, { from: 2, to: 2 }, [])).toEqual({ from: 2, to: 6 })
  })

  test('or the character after it, or the one before it at the end of a line', () => {
    expect(shownRange(doc, { from: 6, to: 6 }, [])).toEqual({ from: 6, to: 7 })
    expect(shownRange(doc, { from: 11, to: 11 }, [])).toEqual({ from: 10, to: 11 })
  })

  test('leaves out a message with no length on an empty line', () => {
    expect(shownRange(doc, { from: 12, to: 12 }, [])).toBeNull()
  })

  test('underlines the whole of any maths it touches', () => {
    const pieces = [{ from: 5, to: 10 }]
    expect(shownRange(doc, { from: 7, to: 8 }, pieces)).toEqual({ from: 5, to: 10 })
    expect(shownRange(doc, { from: 2, to: 6 }, pieces)).toEqual({ from: 2, to: 10 })
    expect(shownRange(doc, { from: 2, to: 5 }, pieces)).toEqual({ from: 2, to: 5 })
  })

  test('keeps within the text', () => {
    expect(shownRange(doc, { from: 15, to: 99 }, [])).toEqual({ from: 15, to: 21 })
  })
})
