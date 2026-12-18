import { expect, test } from 'vitest'
import { gutterIcons, hasLineAbove, hasLineBelow, ICON_NAMES } from '../src/editor/gutterIcons.ts'

const icons = (...marks: Parameters<typeof gutterIcons>[0]) => Object.fromEntries(gutterIcons(marks))

test('one icon on the first line of a warning or a checkmark, even if it spans several', () => {
  expect(icons({ kind: 'goalsAccomplished', first: 1, last: 3 }, { kind: 'warning', first: 5, last: 6 })).toEqual({
    1: 'goals-accomplished',
    5: 'warning',
  })
})

test('an error on one line', () => {
  expect(icons({ kind: 'error', first: 2, last: 2 })).toEqual({ 2: 'error' })
})

test('an error spanning lines has a line down to where it ends', () => {
  expect(icons({ kind: 'error', first: 2, last: 4 })).toEqual({ 2: 'error-init', 3: 'error-i', 4: 'error-l' })
})

test('errors before warnings before checkmarks, on the same line', () => {
  expect(icons({ kind: 'goalsAccomplished', first: 1, last: 1 }, { kind: 'error', first: 1, last: 1 }, { kind: 'warning', first: 1, last: 1 })).toEqual({ 1: 'error' })
  expect(icons({ kind: 'goalsAccomplished', first: 1, last: 1 }, { kind: 'warning', first: 1, last: 1 })).toEqual({ 1: 'warning' })
})

test("an error's line passes through the icons of other messages on the lines it spans", () => {
  expect(
    icons(
      { kind: 'error', first: 1, last: 4 },
      { kind: 'warning', first: 2, last: 2 },
      { kind: 'goalsAccomplished', first: 4, last: 4 },
    ),
  ).toEqual({ 1: 'error-init', 2: 'warning-i-passthrough', 3: 'error-i', 4: 'goals-accomplished-l-passthrough' })
})

test('one error ending where another starts', () => {
  expect(icons({ kind: 'error', first: 1, last: 2 }, { kind: 'error', first: 2, last: 3 })).toEqual({
    1: 'error-init',
    2: 'error-t-passthrough',
    3: 'error-l',
  })
})

test('every name given is a known one, with lines that join up', () => {
  for (const name of ['error', 'error-init', 'error-i', 'error-l', 'error-t', 'warning-l-passthrough', 'goals-accomplished-t-passthrough']) {
    expect(ICON_NAMES).toContain(name)
  }
  expect(ICON_NAMES).toHaveLength(16)
  expect(hasLineAbove('error-init')).toBe(false)
  expect(hasLineBelow('error-init')).toBe(true)
  expect(hasLineAbove('error-l')).toBe(true)
  expect(hasLineBelow('error-l')).toBe(false)
  expect(hasLineBelow('warning-l-passthrough')).toBe(false)
  expect([hasLineAbove('error-t-passthrough'), hasLineBelow('error-t-passthrough')]).toEqual([true, true])
  expect([hasLineAbove('goals-accomplished'), hasLineBelow('goals-accomplished')]).toEqual([false, false])
  expect([hasLineAbove('error'), hasLineBelow('error')]).toEqual([false, false])
})
