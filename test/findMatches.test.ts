import { describe, expect, test } from 'vitest'
import {
  countText,
  currentMatch,
  flexiblePattern,
  isInMath,
  nextMatch,
  previousMatch,
  replacementFor,
  searchFor,
  shownRange,
} from '../src/editor/findMatches.ts'

describe('searches that ignore spacing', () => {
  const finds = (search: string, text: string) => new RegExp(flexiblePattern(search), 'u').exec(text)?.[0] ?? null
  test('around operators', () => {
    expect(finds('n^2', 'have : n ^ 2 = 4')).toBe('n ^ 2')
    expect(finds('n ^ 2', 'n^2')).toBe('n^2')
    expect(finds('(3*x)', '( 3 * x )')).toBe('( 3 * x )')
  })
  test('across lines', () => expect(finds('a+b', 'a\n    + b')).toBe('a\n    + b'))
  test('words still need a space between them', () => {
    expect(finds('by ring', 'by   ring')).toBe('by   ring')
    expect(finds('by ring', 'byring')).toBeNull()
  })
  test('any spelling of a relation', () => {
    expect(finds('x<=4', 'x ≤ 4')).toBe('x ≤ 4')
    expect(finds('x ≥ 4', 'x >= 4')).toBe('x >= 4')
    expect(finds('a != b', 'a ≠ b')).toBe('a ≠ b')
  })
  test("characters that mean something in a regular expression are themselves", () =>
    expect(finds('f(x).1 [h] $', 'f (x).1 [h] $')).toBe('f (x).1 [h] $'))
  test('spaces at the ends are kept', () => expect(finds(' x', 'yx x')).toBe(' x'))
})

describe('what is searched for', () => {
  const asked = { search: '2n', replace: 'n^3', caseSensitive: false, wholeWord: true, regexp: false }
  test('what was typed and its Lean, ignoring spacing, replaced with Lean', () => {
    const searched = searchFor(asked, '2 * n', 'n ^ 3')
    expect(searched).toMatchObject({ regexp: true, literal: false, wholeWord: true, replace: 'n ^ 3' })
    const re = new RegExp(searched.search, 'u')
    expect(re.exec('2n')?.[0]).toBe('2n')
    expect(re.exec('2*n')?.[0]).toBe('2*n')
  })
  test('a replacement with $ and \\ is put in as it is', () => {
    const { replace } = searchFor({ ...asked, replace: 'a$1\\n' }, null, null)
    expect(replacementFor({ replace, regexp: true, literal: false }, { from: 0, to: 1, match: /(x)/.exec('x')! })).toBe('a$1\\n')
  })
  test('a regular expression is searched for as typed', () =>
    expect(searchFor({ ...asked, search: 'n\\^2', regexp: true }, null, null)).toMatchObject({ search: 'n\\^2', replace: 'n^3', literal: false }))
})

// Drawn math from 10 to 20 and from 30 to 40, and an empty piece at 50.
const drawn = [
  { from: 10, to: 20 },
  { from: 30, to: 40 },
  { from: 50, to: 50 },
]
// Two matches in the first math, one in the text, one across the end of the second math.
const matches = [
  { from: 2, to: 4 },
  { from: 12, to: 13 },
  { from: 16, to: 18 },
  { from: 24, to: 26 },
  { from: 38, to: 42 },
]

describe('what a match selects', () => {
  test('a match in the text is itself', () => expect(shownRange(drawn, { from: 2, to: 4 })).toEqual({ from: 2, to: 4 }))
  test('a match in math is the whole math', () => expect(shownRange(drawn, { from: 12, to: 13 })).toEqual({ from: 10, to: 20 }))
  test('a match partly in math takes in the whole math too', () =>
    expect(shownRange(drawn, { from: 38, to: 42 })).toEqual({ from: 30, to: 42 }))
  test('a match touching math is not in it', () => {
    expect(isInMath(drawn[0]!, { from: 20, to: 22 })).toBe(false)
    expect(isInMath(drawn[0]!, { from: 8, to: 10 })).toBe(false)
  })
  test('an empty match is in math only strictly inside it', () => {
    expect(isInMath(drawn[0]!, { from: 10, to: 10 })).toBe(false)
    expect(isInMath(drawn[0]!, { from: 15, to: 15 })).toBe(true)
  })
  test('empty math has nothing in it', () => expect(isInMath(drawn[2]!, { from: 49, to: 51 })).toBe(false))
})

describe('stepping through matches', () => {
  test('from the cursor, the next match after it', () =>
    expect(nextMatch(matches, drawn, { from: 5, to: 5 })).toEqual({ from: 12, to: 13 }))
  test('from math, past every match in it', () =>
    expect(nextMatch(matches, drawn, { from: 10, to: 20 })).toEqual({ from: 24, to: 26 }))
  test('after the last, round to the first', () =>
    expect(nextMatch(matches, drawn, { from: 30, to: 42 })).toEqual({ from: 2, to: 4 }))
  test('back from math, the match before it', () =>
    expect(previousMatch(matches, drawn, { from: 10, to: 20 })).toEqual({ from: 2, to: 4 }))
  test('back from the first, round to the last', () =>
    expect(previousMatch(matches, drawn, { from: 2, to: 4 })).toEqual({ from: 38, to: 42 }))
  test('a single match is found again from itself', () =>
    expect(nextMatch([{ from: 12, to: 13 }], drawn, { from: 10, to: 20 })).toEqual({ from: 12, to: 13 }))
  test('an empty match at the cursor is stepped past', () =>
    expect(nextMatch([{ from: 0, to: 0 }, { from: 5, to: 5 }], [], { from: 0, to: 0 })).toEqual({ from: 5, to: 5 }))
  test('no matches, no step', () => expect(nextMatch([], drawn, { from: 0, to: 0 })).toBeUndefined())
})

describe('which match is selected', () => {
  test('the first match in the selected math', () => expect(currentMatch(matches, drawn, { from: 10, to: 20 })).toBe(1))
  test('a match in the text', () => expect(currentMatch(matches, drawn, { from: 24, to: 26 })).toBe(3))
  test('none, for a selection that is not a match', () => expect(currentMatch(matches, drawn, { from: 24, to: 25 })).toBe(-1))
})

describe('the count', () => {
  test('which of how many', () => expect(countText(12, 2, false)).toBe('3 of 12'))
  test('not on a match', () => expect(countText(12, -1, false)).toBe('? of 12'))
  test('too many to count', () => expect(countText(10_000, 0, true)).toBe('1 of 10000+'))
  test('none', () => expect(countText(0, -1, false)).toBe('No results'))
})

describe('replacements', () => {
  const groups = (...parts: string[]) => Object.assign([...parts], { index: 0, input: parts[0]! }) as RegExpExecArray
  test('a literal search puts in the text as it is', () =>
    expect(replacementFor({ replace: 'a\\n$1', regexp: false, literal: true }, { from: 0, to: 1 })).toBe('a\\n$1'))
  test('a regular expression has its groups, the whole match, and $$', () =>
    expect(
      replacementFor({ replace: '$2 $1 [$&] $$ $3', regexp: true, literal: false }, { from: 0, to: 1, match: groups('ab', 'a', 'b') }),
    ).toBe('b a [ab] $ $3'))
  test('$12 is group 1 then 2 if there are fewer than 12 groups', () =>
    expect(replacementFor({ replace: '$12', regexp: true, literal: false }, { from: 0, to: 1, match: groups('ab', 'a') })).toBe('a2'))
  test('escapes stand for their characters in a regular expression', () =>
    expect(replacementFor({ replace: 'a\\nb\\tc\\\\', regexp: true, literal: false }, { from: 0, to: 1, match: groups('x') })).toBe('a\nb\tc\\'))
})
