import { expect, test } from 'vitest'
import type { LeanDiagnostic } from '../vscode/src/lean.ts'
import { checkmarkFor, cssColour, marksFrom } from '../vscode/src/marks.ts'

const range = (line: number, character: number, endLine: number, endCharacter: number) => ({
  start: { line, character },
  end: { line: endLine, character: endCharacter },
})
const ALL = { showIcons: true, showGoalsAccomplished: true, showUnsolvedGoals: true }

/** As Lean sent it for a finished proof in `npm run test:lean`. */
const goalsAccomplished: LeanDiagnostic = {
  range: range(0, 0, 1, 0),
  fullRange: range(0, 0, 2, 5),
  severity: 3,
  message: 'Goals accomplished!',
  leanTags: [2],
  isSilent: true,
}

const unsolvedGoals: LeanDiagnostic = {
  range: range(0, 40, 0, 42),
  fullRange: range(0, 40, 3, 0),
  severity: 1,
  message: 'unsolved goals',
  leanTags: [1],
}

test('goals accomplished is marked on the first line of its range, not its full range', () => {
  expect(marksFrom([goalsAccomplished], ALL)).toEqual({ icons: [{ kind: 'goalsAccomplished', first: 0, last: 0 }], unsolvedGoals: [] })
})

test("an error spans its full range, which ends on the line before if it ends at a line's start", () => {
  expect(marksFrom([unsolvedGoals], ALL)).toEqual({ icons: [{ kind: 'error', first: 0, last: 2 }], unsolvedGoals: [2] })
})

test('warnings are marked, and infos without tags are not', () => {
  const warning: LeanDiagnostic = { range: range(4, 2, 4, 6), severity: 2, message: 'unused' }
  const info: LeanDiagnostic = { range: range(5, 0, 5, 3), severity: 3, message: 'ℕ' }
  expect(marksFrom([warning, info], ALL).icons).toEqual([{ kind: 'warning', first: 4, last: 4 }])
})

test('the settings turn marks off', () => {
  expect(marksFrom([goalsAccomplished, unsolvedGoals], { ...ALL, showIcons: false })).toEqual({ icons: [], unsolvedGoals: [2] })
  expect(marksFrom([goalsAccomplished], { ...ALL, showGoalsAccomplished: false }).icons).toEqual([])
  expect(marksFrom([unsolvedGoals], { ...ALL, showUnsolvedGoals: false }).unsolvedGoals).toEqual([])
})

test("the checkmark's name and the unsolved-goals colour, from the settings", () => {
  expect(checkmarkFor('Double Checkmark')).toBe('checkmark')
  expect(checkmarkFor('Circled Checkmark')).toBe('circled-checkmark')
  expect(checkmarkFor('Octopus')).toBe('octopus')
  expect(checkmarkFor(undefined)).toBe('checkmark')
  expect(cssColour('editorInfo.foreground')).toBe('var(--vscode-editorInfo-foreground)')
  expect(cssColour('#ff0000')).toBe('#ff0000')
  expect(cssColour('rgba(1, 2, 3, 0.5)')).toBe('rgba(1, 2, 3, 0.5)')
})
