/**
 * Draws the maths in place, and swaps a drawn piece for a MathLive field while it's being edited.
 *
 * Changes made in a field aren't kept yet: however it's left, the original comes back.
 */
import { EditorSelection, Prec, StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, hoverTooltip, keymap, type DecorationSet } from '@codemirror/view'
import { MathfieldElement } from 'mathlive'
import { highlight } from '../core/highlight.ts'
import { renderMaths } from '../ui/maths.ts'
import { findPieces, sourceLines, type Piece } from './pieces.ts'

// The fonts come from the page's stylesheet (see ui/maths.ts).
MathfieldElement.fontsDirectory = null
MathfieldElement.soundsDirectory = null

const isTall = (latex: string) => latex.includes('\\frac')

class DrawnMaths extends WidgetType {
  private readonly latex: string

  constructor(latex: string) {
    super()
    this.latex = latex
  }

  override eq(other: DrawnMaths) {
    return other.latex === this.latex
  }

  override toDOM() {
    const el = renderMaths(this.latex, 'span')
    el.classList.toggle('tall', isTall(this.latex))
    return el
  }

  /** Lets the editor's mouse handler see clicks on the maths. */
  override ignoreEvent() {
    return false
  }
}

class MathsField extends WidgetType {
  private readonly field: MathfieldElement

  constructor(field: MathfieldElement) {
    super()
    this.field = field
  }

  override eq(other: MathsField) {
    return other.field === this.field
  }

  override toDOM() {
    // The editor makes a widget's outer element uneditable, which would stop typing in the field.
    const el = document.createElement('span')
    el.append(this.field)
    return el
  }
}

interface Editing {
  piece: Piece
  field: MathfieldElement
}

interface Maths {
  pieces: Piece[]
  editing: Editing | null
  decorations: DecorationSet
}

const setEditing = StateEffect.define<Editing | null>()

const withDecorations = (pieces: Piece[], editing: Editing | null): Maths => ({
  pieces,
  editing,
  decorations: Decoration.set(
    pieces.map((piece) =>
      Decoration.replace({
        widget: piece === editing?.piece ? new MathsField(editing.field) : new DrawnMaths(piece.latex),
      }).range(piece.from, piece.to),
    ),
  ),
})

const mathsState = StateField.define<Maths>({
  create: (state) => withDecorations(findPieces(state.doc.toString()), null),
  update(maths, tr) {
    let { pieces, editing } = maths
    if (tr.docChanged) {
      pieces = findPieces(tr.newDoc.toString())
      if (editing) {
        // Carry on editing if the file changed elsewhere, but not if this piece changed.
        const from = tr.changes.mapPos(editing.piece.from, 1)
        const to = tr.changes.mapPos(editing.piece.to, -1)
        const { latex } = editing.piece
        const piece = pieces.find((p) => p.from === from && p.to === to && p.latex === latex)
        editing = piece ? { ...editing, piece } : null
      }
    }
    for (const effect of tr.effects) if (effect.is(setEditing)) editing = effect.value
    return pieces === maths.pieces && editing === maths.editing ? maths : withDecorations(pieces, editing)
  },
  provide: (field) => [
    EditorView.decorations.from(field, (maths) => maths.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).decorations),
  ],
})

/** Where the cursor goes in a field when it opens. */
type Entry = 'start' | 'end' | { x: number; y: number }

function startEditing(view: EditorView, piece: Piece, entry: Entry) {
  const field = createField(view, piece.latex)
  view.dispatch({
    effects: [
      setEditing.of({ piece, field }),
      ...(typeof entry === 'string' ? [EditorView.scrollIntoView(piece.from)] : []),
    ],
    selection: { anchor: piece.from },
  })
  // The rest needs the field to be on the page, which dispatch has just done. Focusing also draws
  // its contents, so that has to come before finding a position from coordinates.
  field.menuItems = []
  field.focus()
  // MathLive waits 60 ms before taking the keyboard focus. Keys pressed in that time would be lost.
  field.shadowRoot?.querySelector<HTMLElement>('[part=keyboard-sink]')?.focus({ preventScroll: true })
  if (entry === 'start') field.position = 0
  else if (entry === 'end') field.position = field.lastOffset
  else field.position = Math.max(0, field.getOffsetFromPoint(entry.x, entry.y))
}

function createField(view: EditorView, latex: string): MathfieldElement {
  const field = new MathfieldElement({ mathVirtualKeyboardPolicy: 'manual' })
  field.className = 'maths-field'
  field.classList.toggle('tall', isTall(latex))
  field.value = latex

  const editing = () => {
    const current = view.state.field(mathsState).editing
    return current?.field === field ? current : null
  }

  field.addEventListener(
    'keydown',
    (event) => {
      // While a \command is being typed, these keys finish it.
      if ((event.key !== 'Enter' && event.key !== 'Escape') || field.mode === 'latex') return
      event.preventDefault()
      event.stopPropagation()
      const current = editing()
      if (current) stopEditing(view, current.piece.to)
    },
    { capture: true },
  )

  field.addEventListener('move-out', (event) => {
    event.preventDefault()
    const { direction } = event.detail
    // MathLive is still using the field at this point, so let it finish before removing it.
    queueMicrotask(() => {
      const current = editing()
      if (!current) return
      const { piece } = current
      if (direction === 'forward') stopEditing(view, piece.to)
      else if (direction === 'backward') stopEditing(view, piece.from)
      else {
        const step = direction === 'upward' ? -1 : 1
        const edge = step < 0 ? piece.from : piece.to
        if (!moveToLine(view, piece.from, step, caretX(field), piece.expression)) stopEditing(view, edge)
      }
    })
  })

  // Clicking away. This waits for the click to be dealt with, as that may open another field.
  field.addEventListener('blur', () =>
    queueMicrotask(() => {
      // Switching to another window isn't leaving the field.
      if (!document.hasFocus() || document.activeElement === field || !editing()) return
      view.dispatch({ effects: setEditing.of(null) })
    }),
  )
  return field
}

/** Puts the drawn maths back, and the cursor in the text at `pos`. */
function stopEditing(view: EditorView, pos: number, goalColumn?: number) {
  view.dispatch({
    effects: setEditing.of(null),
    selection: EditorSelection.cursor(pos, undefined, undefined, goalColumn),
    scrollIntoView: true,
  })
  view.focus()
}

/** The cursor's horizontal position on the page. */
function caretX(field: MathfieldElement): number {
  return (
    field.getElementInfo(field.position)?.bounds?.right ??
    field.getElementInfo(field.position + 1)?.bounds?.left ??
    field.getBoundingClientRect().left
  )
}

/**
 * Moves from the line holding `pos` to the one above or below, as close as possible to `x`. Opens
 * the maths there if that's where `x` falls, or if it continues `expression`. Returns false if
 * there's no such line.
 */
function moveToLine(view: EditorView, pos: number, step: 1 | -1, x: number, expression?: number): boolean {
  const { doc } = view.state
  const number = doc.lineAt(pos).number + step
  if (number < 1 || number > doc.lines) return false
  const line = doc.line(number)
  const goalColumn = x - view.contentDOM.getBoundingClientRect().left

  // Positions on the page are only known for lines that are drawn.
  if (!view.coordsAtPos(line.from)) view.dispatch({ effects: EditorView.scrollIntoView(line.from) })
  const { node } = view.domAtPos(line.from)
  const lineElement = (node instanceof Element ? node : node.parentElement)?.closest('.cm-line')
  if (!lineElement) {
    stopEditing(view, line.from, goalColumn)
    return true
  }
  const box = lineElement.getBoundingClientRect()
  const y = (box.top + box.bottom) / 2

  for (const piece of view.state.field(mathsState).pieces) {
    if (piece.from < line.from || piece.to > line.to) continue
    const left = view.coordsAtPos(piece.from, 1)?.left
    const right = view.coordsAtPos(piece.to, -1)?.right
    const isUnderX = left !== undefined && right !== undefined && left <= x && x <= right
    if (piece.expression === expression || isUnderX) {
      startEditing(view, piece, { x, y })
      return true
    }
  }
  const target = view.posAtCoords({ x, y }, false)
  stopEditing(view, Math.min(Math.max(target, line.from), line.to), goalColumn)
  return true
}

/** ← and →: into the maths if the cursor is next to it, otherwise one character along. */
const moveSideways = (forward: boolean) => (view: EditorView) => {
  const { main } = view.state.selection
  if (!main.empty) return false
  const piece = view.state.field(mathsState).pieces.find((p) => (forward ? p.from : p.to) === main.head)
  if (piece) startEditing(view, piece, forward ? 'start' : 'end')
  else view.dispatch({ selection: EditorSelection.single(view.moveByChar(main, forward).head), scrollIntoView: true })
  return true
}

const moveVertically = (step: 1 | -1) => (view: EditorView) => {
  const { main } = view.state.selection
  if (!main.empty) return false
  const x =
    main.goalColumn === undefined
      ? view.coordsAtPos(main.head, main.assoc || 1)?.left
      : main.goalColumn + view.contentDOM.getBoundingClientRect().left
  return x !== undefined && moveToLine(view, main.head, step, x)
}

const openOnClick = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false
    const drawn = (event.target as Element).closest('.maths')
    if (!drawn) return false
    const pos = view.posAtDOM(drawn)
    const piece = view.state.field(mathsState).pieces.find((p) => p.from === pos)
    if (!piece) return false
    event.preventDefault()
    startEditing(view, piece, { x: event.clientX, y: event.clientY })
    return true
  },
})

/** Shows the Lean source of the whole expression under the mouse, unless one is being edited. */
const leanTooltip = hoverTooltip(
  (view, pos) => {
    const { pieces, editing } = view.state.field(mathsState)
    const piece = pieces.find((p) => p.from === pos)
    if (!piece || editing) return null
    const end = pieces.findLast((p) => p.expression === piece.expression)!.to
    return {
      pos: piece.from,
      end: piece.to,
      above: true,
      create: () => ({ dom: drawSource(view.state.doc.toString(), piece.expression, end) }),
    }
  },
  { hideOnChange: true },
)

function drawSource(text: string, start: number, end: number): HTMLElement {
  const dom = document.createElement('div')
  dom.className = 'lean-source'
  const spans = highlight(text).filter((span) => span.start < end && span.end > start)
  for (const { from, to } of sourceLines(text, start, end)) {
    const line = document.createElement('div')
    let done = from
    for (const span of spans) {
      if (span.start < done || span.end > to) continue
      const el = document.createElement('span')
      el.className = `lean-${span.kind}`
      el.textContent = text.slice(span.start, span.end)
      line.append(text.slice(done, span.start), el)
      done = span.end
    }
    line.append(text.slice(done, to))
    dom.append(line)
  }
  return dom
}

export const maths: Extension = [
  mathsState,
  leanTooltip,
  openOnClick,
  Prec.high(
    keymap.of([
      { key: 'ArrowLeft', run: moveSideways(false) },
      { key: 'ArrowRight', run: moveSideways(true) },
      { key: 'ArrowUp', run: moveVertically(-1) },
      { key: 'ArrowDown', run: moveVertically(1) },
    ]),
  ),
]
