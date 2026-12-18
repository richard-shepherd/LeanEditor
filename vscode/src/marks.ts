/**
 * Lean's marks for a file, from its messages, as the Lean extension's `LeanTaskGutter` finds them
 * (v0.0.246): which lines get an icon in the gutter, and which lines end an unsolved-goals error.
 * Which icon each line shows is the page's choice (`src/editor/gutterIcons.ts`).
 */
import type { MarkKind } from '../../src/editor/host.ts'
import type { LeanDiagnostic } from './lean.ts'

const UNSOLVED_GOALS = 1
const GOALS_ACCOMPLISHED = 2

/** What the Lean extension's settings say to show. */
export interface MarkSettings {
  /** `lean4.showDiagnosticGutterDecorations`, unless the Error Lens extension shows gutter icons. */
  showIcons: boolean
  /** `lean4.goalsAccomplishedDecorationKind` isn't `Off`. */
  showGoalsAccomplished: boolean
  /** `lean4.showUnsolvedGoalsDecoration`. */
  showUnsolvedGoals: boolean
}

/** A mark on lines `first` to `last`, counted from 0. */
export interface LinesMark {
  kind: MarkKind
  first: number
  last: number
}

const isTagged = (d: LeanDiagnostic, tag: number) => d.leanTags?.includes(tag) ?? false

/** An error's `fullRange`, as its `range` may only be its start. */
const rangeOf = (d: LeanDiagnostic) => (d.severity === 1 && d.fullRange ? d.fullRange : d.range)

/** A range's last line. One ending at the start of a line ends on the line before. */
function lastLine({ start, end }: LeanDiagnostic['range']): number {
  if (start.line === end.line) return end.line
  return end.character === 0 ? end.line - 1 : end.line
}

/** The lines with icons, and the lines that end an unsolved-goals error (for 🛠). */
export function marksFrom(diagnostics: readonly LeanDiagnostic[], settings: MarkSettings): { icons: LinesMark[]; unsolvedGoals: number[] } {
  const icons: LinesMark[] = []
  if (settings.showIcons) {
    for (const d of diagnostics) {
      const kind: MarkKind | undefined =
        d.severity === 1 ? 'error'
        : d.severity === 2 ? 'warning'
        : isTagged(d, GOALS_ACCOMPLISHED) && settings.showGoalsAccomplished ? 'goalsAccomplished'
        : undefined
      if (!kind) continue
      const range = rangeOf(d)
      icons.push({ kind, first: range.start.line, last: lastLine(range) })
    }
  }
  const unsolvedGoals = settings.showUnsolvedGoals
    ? diagnostics.filter((d) => isTagged(d, UNSOLVED_GOALS)).map((d) => lastLine(rangeOf(d)))
    : []
  return { icons, unsolvedGoals }
}

/** The goals-accomplished icon's name for `lean4.goalsAccomplishedDecorationKind`, as in the icons' file names. */
export function checkmarkFor(kind: string | undefined): string {
  return { 'Circled Checkmark': 'circled-checkmark', Octopus: 'octopus', Tada: 'tada' }[kind ?? ''] ?? 'checkmark'
}

/**
 * A colour from `lean4.unsolvedGoalsDecoration…ThemeColor` as CSS. As in the Lean extension, it's a CSS
 * colour if it starts with `#`, `rgb(`, `rgba(`, `hsl(` or `hsla(`, and otherwise the id of a VS Code
 * theme colour, such as `editorInfo.foreground`, which VS Code gives webviews as a variable.
 */
export function cssColour(value: string): string {
  return /^(#|rgba?\(|hsla?\()/.test(value) ? value : `var(--vscode-${value.replaceAll('.', '-')})`
}
