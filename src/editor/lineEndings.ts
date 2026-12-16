import { minimalChange } from './minimalChange.ts'

const ENDING = /\r\n|\r|\n/g

/** The text as the editor has it, with every line ending as `\n`. */
export const normalise = (text: string): string => text.replace(ENDING, '\n')

/**
 * Changes `original` so that its content is `edited`, which has `\n` line endings. Lines keep the
 * endings they had, even if those are mixed, and new lines get the most common one.
 */
export function withLineEndings(original: string, edited: string): string {
  const old = normalise(original)
  const change = minimalChange(old, edited)
  if (!change) return original
  const endings = original.match(ENDING) ?? []
  const count = (ending: string) => endings.filter((e) => e === ending).length
  const usual = count('\r\n') > count('\n') ? '\r\n' : '\n'

  const breaks = (text: string) => text.split('\n').length - 1
  const before = breaks(old.slice(0, change.from))
  const after = breaks(old.slice(change.to))
  const changed = endings.slice(before, endings.length - after)
  const added = Array.from({ length: breaks(change.insert) }, (_, i) => changed[i] ?? usual)
  const all = [...endings.slice(0, before), ...added, ...endings.slice(endings.length - after)]
  return edited.split('\n').map((line, i) => line + (all[i] ?? '')).join('')
}
