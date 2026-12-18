/**
 * Which of Lean's gutter icons each line gets, as the Lean extension's `LeanTaskGutter` chooses them
 * (written for v0.0.246): one per line, errors before warnings before goals accomplished, and a line
 * down through the lines of an error that spans several. The names are those of the icons in its
 * `media/diagnostic-gutter-icons` folder, except that `goals-accomplished` stands for the chosen
 * checkmark, such as `goals-accomplished-checkmark`.
 */
import type { MarkKind } from './host.ts'

/** A message's mark, on lines `first` to `last` (counted from 1, as in CodeMirror). */
export interface LineMark {
  kind: MarkKind
  first: number
  last: number
}

const RANK: Record<MarkKind, number> = { goalsAccomplished: 0, warning: 1, error: 2 }

const BASE: Record<MarkKind, string> = { error: 'error', warning: 'warning', goalsAccomplished: 'goals-accomplished' }

interface LineState {
  /** The mark starting on the line that wins, and whether it's an error spanning several lines. */
  start?: { kind: MarkKind; isMultiLine: boolean }
  /** An error that started on an earlier line goes on past this one. */
  continues: boolean
  /** An error that started on an earlier line ends on this one. */
  ends: boolean
}

/** Each line that has an icon, and the icon's name. */
export function gutterIcons(marks: readonly LineMark[]): Map<number, string> {
  const lines = new Map<number, LineState>()
  const add = (line: number, state: LineState) => {
    const old = lines.get(line)
    if (!old) return void lines.set(line, state)
    let start = old.start ?? state.start
    if (old.start && state.start) {
      start = {
        kind: RANK[old.start.kind] >= RANK[state.start.kind] ? old.start.kind : state.start.kind,
        isMultiLine: old.start.isMultiLine || state.start.isMultiLine,
      }
    }
    lines.set(line, { start, continues: old.continues || state.continues, ends: old.ends || state.ends })
  }
  for (const { kind, first, last } of marks) {
    // Only errors span lines: a warning or a checkmark is on its first line.
    const isMultiLine = kind === 'error' && last > first
    add(first, { start: { kind, isMultiLine }, continues: false, ends: false })
    if (isMultiLine) for (let line = first + 1; line <= last; line++) add(line, { continues: line < last, ends: line === last })
  }
  const icons = new Map<number, string>()
  for (const [line, state] of lines) icons.set(line, iconName(state))
  return icons
}

function iconName({ start, continues, ends }: LineState): string {
  if (!start) return continues && ends ? 'error-t' : continues ? 'error-i' : 'error-l'
  if (start.kind === 'error') {
    if (!continues && !ends) return start.isMultiLine ? 'error-init' : 'error'
    if (!continues) return start.isMultiLine ? 'error-t-passthrough' : 'error-l-passthrough'
    return ends ? 'error-t-passthrough' : 'error-i-passthrough'
  }
  const base = BASE[start.kind]
  if (!continues && !ends) return base
  return `${base}-${continues && ends ? 't' : continues ? 'i' : 'l'}-passthrough`
}

/** Every icon name `gutterIcons` gives. */
export const ICON_NAMES: readonly string[] = [
  'error',
  'error-init',
  ...['i', 'l', 't'].flatMap((shape) => [`error-${shape}`, `error-${shape}-passthrough`]),
  ...['warning', 'goals-accomplished'].flatMap((base) => [base, ...['i', 'l', 't'].map((shape) => `${base}-${shape}-passthrough`)]),
]

/** Whether an error's line comes into the icon from the line above. */
export const hasLineAbove = (name: string) => /-[ilt](-|$)/.test(name)
/** Whether an error's line goes on from the icon to the line below. */
export const hasLineBelow = (name: string) => name === 'error-init' || /-[it](-|$)/.test(name)
