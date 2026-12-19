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

/**
 * The cursor's position for the status bar, as VS Code's text editor shows it, from 1: `Ln 5, Col 12`, with
 * `(7 selected)` after it if `selected` characters are. In an open math field, `math` is its math's Lean, shown
 * as the columns it covers: `Ln 4, Col 9–21`.
 */
export function cursorText(head: LinePosition, selected: number, math?: { from: LinePosition; to: LinePosition }): string {
  if (math) {
    const from = math.from.character + 1
    const to = math.to.character
    return `Ln ${math.from.line + 1}, Col ${to > from ? `${from}–${to}` : from}`
  }
  return `Ln ${head.line + 1}, Col ${head.character + 1}` + (selected > 0 ? ` (${selected} selected)` : '')
}

/**
 * Where Go to Line goes for `input`, as VS Code reads it: a line, or a line and column after `:` or `,`, from 1,
 * kept within the file's `lineLengths`. `undefined` if it isn't a line number.
 */
export function goToLineTarget(input: string, lineLengths: number[]): LinePosition | undefined {
  const match = /^\s*(\d+)\s*(?:[:,]\s*(\d+)\s*)?$/.exec(input)
  if (!match || lineLengths.length === 0) return undefined
  const line = Math.min(Math.max(Number(match[1]), 1), lineLengths.length) - 1
  const column = match[2] === undefined ? 1 : Math.max(Number(match[2]), 1)
  return { line, character: Math.min(column - 1, lineLengths[line]!) }
}
