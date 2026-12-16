/** Lean's abbreviations, such as `\R` for ℝ, in the text around the maths. They work as in VS Code. */
import { AbbreviationProvider } from '@leanprover/unicode-input'

const provider = new AbbreviationProvider({ abbreviationCharacter: '\\', customTranslations: {}, eagerReplacementEnabled: true })
const all = Object.keys(provider.getSymbolsByAbbreviation())

export interface Replacement {
  /** How many characters to replace before the cursor. */
  length: number
  insert: string
  /** Where the cursor goes in `insert`. */
  cursor: number
}

/**
 * What to do about an abbreviation at the end of `before`, the line up to the cursor, when `next`
 * is typed. Gives null if there isn't one, or if `next` could be part of it.
 */
export function replaceAbbreviation(before: string, next = ''): Replacement | null {
  const typed = /\\([^\s\\]+)$/.exec(before)?.[1]
  if (!typed || (next && all.some((a) => a.startsWith(typed + next)))) return null
  const symbol = provider.getReplacementText(typed)
  if (symbol === undefined) return null
  // For example, `\<>` gives `⟨⟩` with the cursor in the middle.
  const cursor = symbol.indexOf('$CURSOR')
  const insert = symbol.replace('$CURSOR', '')
  return { length: typed.length + 1, insert, cursor: cursor < 0 ? insert.length : cursor }
}
