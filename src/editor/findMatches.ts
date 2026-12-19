/**
 * Find and Replace's choices about matches, kept apart from the editor so they can be tested alone.
 * The search is over the Lean text, so it also finds matches inside drawn math. A match there can't be
 * shown on its own, so the whole of the math it's in is what's selected and highlighted.
 */

/** A match in the text, with the regular expression's match for a regular expression search. */
export interface Match {
  from: number
  to: number
  match?: RegExpExecArray
}

/** A range of the text. */
export interface Range {
  from: number
  to: number
}

/** Whether a match is in drawn math, or partly. An empty match, such as `^`, has to be strictly inside it. */
export function isInMath(piece: Range, { from, to }: Range): boolean {
  if (piece.from === piece.to) return false
  return from === to ? piece.from < from && from < piece.to : piece.from < to && from < piece.to
}

/** What a match selects: the match itself, widened to the whole of any drawn math it's in. */
export function shownRange(drawn: readonly Range[], match: Range): Range {
  let shown = { from: match.from, to: match.to }
  for (const piece of drawn) {
    if (!isInMath(piece, match)) continue
    shown = { from: Math.min(shown.from, piece.from), to: Math.max(shown.to, piece.to) }
  }
  return shown
}

const isSame = (a: Range, b: Range) => a.from === b.from && a.to === b.to

/** The match that `selection` shows, as its index in `matches`, or -1 if it isn't one. */
export const currentMatch = (matches: readonly Match[], drawn: readonly Range[], selection: Range): number =>
  matches.findIndex((m) => isSame(shownRange(drawn, m), selection))

/**
 * The match after `selection`, going round to the first one after the end. Matches inside what's
 * selected are skipped, so math with several matches in it is stepped over at once.
 */
export function nextMatch(matches: readonly Match[], drawn: readonly Range[], selection: Range): Match | undefined {
  const isNew = (m: Match) => !isSame(shownRange(drawn, m), selection)
  return matches.find((m) => m.from >= selection.to && isNew(m)) ?? matches.find(isNew) ?? matches[0]
}

/** The match before `selection`, going round to the last one before the start. */
export function previousMatch(matches: readonly Match[], drawn: readonly Range[], selection: Range): Match | undefined {
  const isNew = (m: Match) => !isSame(shownRange(drawn, m), selection)
  return matches.findLast((m) => m.to <= selection.from && isNew(m)) ?? matches.findLast(isNew) ?? matches.at(-1)
}

/** What the search needs to know to replace a match, as in CodeMirror's `SearchQuery`. */
export interface Replacing {
  replace: string
  regexp: boolean
  /** Escapes such as `\n` are taken as they are, rather than as a new line. */
  literal: boolean
}

/**
 * The text that replaces `match`. As in VS Code and CodeMirror, a regular expression's replacement can
 * have `$1` and so on for its groups, `$&` for the whole match and `$$` for `$`, and `\n`, `\t`, `\r`
 * and `\\` stand for their characters unless the search is literal.
 */
export function replacementFor({ replace, regexp, literal }: Replacing, match: Match): string {
  const text = literal
    ? replace
    : replace.replace(/\\([nrt\\])/g, (_, ch: string) => ({ n: '\n', r: '\r', t: '\t' })[ch] ?? '\\')
  if (!regexp || !match.match) return text
  const groups = match.match
  return text.replace(/\$([$&]|\d+)/g, (all, i: string) => {
    if (i === '&') return groups[0]
    if (i === '$') return '$'
    for (let length = i.length; length > 0; length--) {
      const n = Number(i.slice(0, length))
      if (n > 0 && n < groups.length) return (groups[n] ?? '') + i.slice(length)
    }
    return all
  })
}

/** What the count of matches says: `3 of 12`, `? of 12` when the selection isn't one, or `No results`. */
export function countText(total: number, current: number, isMore: boolean): string {
  if (total === 0) return 'No results'
  const of = `${isMore ? `${total}+` : total}`
  return `${current < 0 ? '?' : current + 1} of ${of}`
}
