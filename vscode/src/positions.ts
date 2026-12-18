/** Turns VS Code's positions (line and character) into offsets in a text with `\n` line endings. */

export interface LinePosition {
  line: number
  character: number
}

/** The position of `offset` in `text`. Characters count UTF-16 code units, as in VS Code and Lean. */
export function positionIn(text: string, offset: number): LinePosition {
  const before = text.slice(0, offset)
  const line = before.split('\n').length - 1
  return { line, character: offset - (before.lastIndexOf('\n') + 1) }
}

/** Offsets for positions in `text`. Positions past the end of a line or of the text are kept within it. */
export function offsetsIn(text: string): (position: LinePosition) => number {
  const starts = [0]
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1)
  return ({ line, character }) => {
    if (line >= starts.length) return text.length
    const start = starts[Math.max(0, line)]!
    const end = line + 1 < starts.length ? starts[line + 1]! - 1 : text.length
    return Math.min(start + Math.max(0, character), end)
  }
}
