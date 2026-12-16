import { readFileSync, readdirSync } from 'node:fs'
import { validateLatex } from 'mathlive/ssr'
import { describe, expect, test } from 'vitest'
import { findMathRanges } from '../src/core/scanner.ts'
import { toLatex, toLatexLines } from '../src/core/toLatex.ts'
import { toLean } from '../src/core/toLean.ts'

const dir = new URL('./fixtures/', import.meta.url)
const files = readdirSync(dir).filter((f) => f.endsWith('.lean'))
/** Maths in the fixtures that stays as text, because there's no drawn version of it yet. */
const NOT_DRAWN_YET = new Set(['a ^ 2 = 0 ∧ b ^ 2 = 0'])
const withoutSpace = (s: string) => s.replace(/\s+/g, '')

describe.each(files)('%s', (file) => {
  const text = readFileSync(new URL(encodeURIComponent(file), dir), 'utf8')
  const ranges = findMathRanges(text)

  test('every range parses, round-trips and gives valid LaTeX', () => {
    for (const { start, end, expr, problem } of ranges) {
      const source = text.slice(start, end)
      if (NOT_DRAWN_YET.has(source)) {
        // If this fails, it can be drawn now, so take it off the list.
        expect(problem, source).toBeDefined()
        continue
      }
      expect(problem, source).toBeUndefined()
      expect(withoutSpace(toLean(expr!))).toBe(withoutSpace(source))
      expect(validateLatex(toLatex(expr!)), source).toEqual([])
      const lines = toLatexLines(expr!, text)
      expect(lines, source).toHaveLength(source.split('\n').length)
      for (const line of lines!) expect(validateLatex(line), line).toEqual([])
    }
  })

  // Counted independently of the scanner, with comments removed, so that missed maths shows up.
  test('no statements are missed', () => {
    const code = text.replace(/\/-[^]*?-\//g, '').replace(/--.*/g, '')
    const count = (re: RegExp) => code.match(re)?.length ?? 0
    const found = (kind: string) => ranges.filter((r) => r.kind === kind).length
    expect(found('goal')).toBe(count(/^example/gm))
    expect(found('hypothesis')).toBe(count(/\(_?h\w*\s*:/g))
    expect(found('have')).toBe(count(/\bhave \w+ :(?!=)/g))
    expect(found('calc')).toBe(count(/^\s*_\s*[=≠<>≤≥]/gm) + count(/\bcalc\b/g))
  })
})
