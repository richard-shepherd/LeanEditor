/**
 * Lean's feedback, passed on by the host, as in VS Code: its messages (errors, warnings, infos)
 * underlined where they are, with the text on hover, and the lines it's still checking marked in the
 * gutter. Both move with the text while it's edited, until newer ones arrive.
 */
import { RangeSet, StateEffect, StateField, type EditorState, type Extension, type Range, type Text } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, gutter, hoverTooltip, type DecorationSet } from '@codemirror/view'
import type { Diagnostic, Progress, Severity } from './host.ts'
import { mapRange, shownRange } from './feedbackRanges.ts'
import { mathsState } from './maths.ts'

/** Lean's messages, with positions in the page's text. */
export const setDiagnostics = StateEffect.define<Diagnostic[]>()
/** The lines Lean is still checking, with positions in the page's text. */
export const setProgress = StateEffect.define<Progress[]>()

const diagnosticsState = StateField.define<Diagnostic[]>({
  create: () => [],
  update(diagnostics, tr) {
    for (const effect of tr.effects) if (effect.is(setDiagnostics)) return effect.value
    return tr.docChanged ? diagnostics.map((d) => mapRange(d, tr.changes)) : diagnostics
  },
})

const ORDER: Severity[] = ['error', 'warning', 'info', 'hint']

/** Each message with where it's underlined, errors last, so their underlines are drawn on top. */
function shownDiagnostics(state: EditorState): { diagnostic: Diagnostic; from: number; to: number }[] {
  const { pieces } = state.field(mathsState)
  return state
    .field(diagnosticsState)
    .flatMap((diagnostic) => {
      const shown = shownRange(state.doc, diagnostic, pieces)
      return shown ? [{ diagnostic, ...shown }] : []
    })
    .sort((a, b) => ORDER.indexOf(b.diagnostic.severity) - ORDER.indexOf(a.diagnostic.severity))
}

const underlinesFor = (state: EditorState): DecorationSet =>
  Decoration.set(
    shownDiagnostics(state).map(({ diagnostic, from, to }) =>
      Decoration.mark({ class: `lean-diagnostic lean-${diagnostic.severity}`, inclusive: true }).range(from, to),
    ),
    true,
  )

/**
 * Outer decorations, like the long lines', so that they go round the maths, not into it.
 *
 * While a maths field is open, the underlines on its line stay as they are, as in the playground the
 * long lines do. Changing them makes the editor draw the line again, which moves the field to a new
 * element and takes away its keyboard focus, closing it. The line catches up when the field closes.
 */
const underlines = StateField.define<DecorationSet>({
  create: underlinesFor,
  update(old, tr) {
    const isChanged = <T>(field: StateField<T>) => tr.startState.field(field) !== tr.state.field(field)
    if (!tr.docChanged && !isChanged(mathsState) && !isChanged(diagnosticsState)) return old
    const latest = underlinesFor(tr.state)
    const field = tr.state.field(mathsState).editing?.piece
    if (!field) return latest
    const line = tr.state.doc.lineAt(field.from)
    const kept: Range<Decoration>[] = []
    old.map(tr.changes).between(line.from, line.to, (from, to, underline) => void kept.push(underline.range(from, to)))
    return latest.update({ filter: (from, to) => to < line.from || line.to < from, add: kept, sort: true })
  },
  provide: (field) => EditorView.outerDecorations.from(field),
})

/** The messages under the mouse, below the text. The maths' Lean source goes above it. */
const messageTooltip = hoverTooltip((view, pos, side) => {
  const found = shownDiagnostics(view.state)
    .filter(({ from, to }) => (from < pos || (from === pos && side > 0)) && (pos < to || (pos === to && side < 0)))
    .reverse()
  if (found.length === 0) return null
  return {
    pos: Math.min(...found.map((d) => d.from)),
    end: Math.max(...found.map((d) => d.to)),
    create: () => {
      const dom = document.createElement('div')
      dom.className = 'lean-messages'
      for (const { diagnostic } of found) {
        const el = document.createElement('div')
        el.className = `lean-message lean-message-${diagnostic.severity}`
        el.textContent = diagnostic.message
        dom.append(el)
      }
      return { dom }
    },
  }
})

class ProgressMarker extends GutterMarker {
  override readonly elementClass: string

  constructor(isFatal: boolean) {
    super()
    this.elementClass = isFatal ? 'lean-stopped' : 'lean-processing'
  }

  override eq(other: ProgressMarker) {
    return other.elementClass === this.elementClass
  }
}
const processing = new ProgressMarker(false)
const stopped = new ProgressMarker(true)

function markersFor(doc: Text, progress: Progress[]): RangeSet<GutterMarker> {
  const markers: Range<GutterMarker>[] = []
  for (const { from, to, isFatal } of progress) {
    const last = doc.lineAt(Math.min(to, doc.length)).number
    for (let n = doc.lineAt(Math.min(from, doc.length)).number; n <= last; n++) {
      markers.push((isFatal ? stopped : processing).range(doc.line(n).from))
    }
  }
  return RangeSet.of(markers, true)
}

const progressState = StateField.define<{ progress: Progress[]; markers: RangeSet<GutterMarker> }>({
  create: () => ({ progress: [], markers: RangeSet.empty }),
  update(value, tr) {
    let { progress } = value
    for (const effect of tr.effects) if (effect.is(setProgress)) progress = effect.value
    if (progress === value.progress && !tr.docChanged) return value
    if (progress === value.progress) progress = progress.map((p) => mapRange(p, tr.changes))
    return { progress, markers: markersFor(tr.newDoc, progress) }
  },
})

/** Lean's feedback, for hosts that pass it on. The gutter goes before the line numbers, as in VS Code. */
export const leanFeedback: Extension = [
  diagnosticsState,
  progressState,
  underlines,
  messageTooltip,
  gutter({ class: 'lean-progress', markers: (view) => view.state.field(progressState).markers }),
]
