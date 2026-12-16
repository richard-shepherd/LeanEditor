import { tokenize } from '../core/lexer.ts'

export interface Edit {
  from: number
  to: number
  insert: string
  /** Where the cursor goes in the new text. */
  cursor: number
}

const isInCommentOrString = (text: string, pos: number): boolean => {
  const comments: { start: number; end: number }[] = []
  const strings = tokenize(text, comments).filter((t) => t.kind === 'string')
  return [...comments, ...strings].some(({ start, end }) => start < pos && pos < end)
}

/**
 * Closes block comments as they're typed. Says what to do when `key` is pressed at `pos`, or gives
 * null if it should do what it normally does.
 */
export function editComment(text: string, pos: number, key: string): Edit | null {
  const isBetween = text.startsWith('-/', pos)
  if (key === '-' && text[pos - 1] === '/' && !isBetween) {
    if (isInCommentOrString(text, pos - 1)) return null
    // `//-` isn't the start of a comment.
    if (text[pos - 2] === '/') return null
    return { from: pos, to: pos, insert: '--/', cursor: pos + 1 }
  }
  if (!isBetween) return null
  // Typing the `-/` that's already there moves past it.
  if (key === '/' && text[pos - 1] === '-') return { from: pos - 1, to: pos, insert: '', cursor: pos + 1 }

  const lineStart = text.lastIndexOf('\n', pos - 1) + 1
  const opening = /^(\s*)\/-[-!]?[ \t]*$/.exec(text.slice(lineStart, pos))
  if (key === 'Enter' && opening) {
    const indent = opening[1]!
    return { from: pos, to: pos, insert: `\n${indent}\n${indent}`, cursor: pos + 1 + indent.length }
  }
  // Undoes the `-/` along with the `/-`.
  if (key === 'Backspace' && text.slice(pos - 2, pos) === '/-') return { from: pos - 1, to: pos + 2, insert: '', cursor: pos - 1 }
  return null
}
