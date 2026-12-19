/**
 * Go to Definition, as in VS Code: F12, or Ctrl+click (Cmd+click on a Mac), on a name goes to where it's
 * defined, asked of Lean through the host. A definition in the same file moves the cursor there; one
 * elsewhere is shown by the host. Go Back and Go Forward (Alt+← and Alt+→, or Ctrl+- and Ctrl+Shift+- on a
 * Mac) return through the page's own jumps, then the host's history, as VS Code's do. Nothing is asked for
 * drawn math for now.
 */
import { Prec, StateEffect, StateField, type Extension } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { fromTextWithField, isInDrawnMath, mathState, selectInText, toTextWithField } from './math.ts'

/** Lean's definition of the name at a position in the text to save: where it is in the same file, or `null`. */
export type AskDefinition = (pos: number) => Promise<number | null>
export type Navigate = (direction: 'back' | 'forward') => void

/** Where the cursor was before each jump, and where it was before each Go Back, in the editor's text. */
interface Jumps {
  back: readonly number[]
  forward: readonly number[]
}

const setJumps = StateEffect.define<Jumps>()

/** The page's jumps, kept in place as the text changes. */
export const jumps = StateField.define<Jumps>({
  create: () => ({ back: [], forward: [] }),
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setJumps)) return effect.value
    if (!tr.docChanged) return value
    const map = (positions: readonly number[]) => positions.map((pos) => tr.changes.mapPos(pos))
    return { back: map(value.back), forward: map(value.forward) }
  },
})

/** At most this many jumps are kept, as in VS Code's history. */
const MAX_JUMPS = 50

/** Where the cursor is, in the editor's text. */
const cursor = (view: EditorView) => view.state.selection.main.head

/** Moves the cursor to `pos` in the editor's text, leaving any open field first. */
const moveTo = (view: EditorView, pos: number) => selectInText(view, toTextWithField(view.state, pos))

/**
 * Goes to the definition of the name at `pos`, in the editor's text. Go Back returns to `pos` (where the
 * cursor is, or where Ctrl+click was).
 */
async function goToDefinitionAt(view: EditorView, pos: number, ask: AskDefinition) {
  if (isInDrawnMath(view.state, pos)) return
  const state = view.state
  const found = await ask(toTextWithField(state, pos)).catch(() => null)
  // The text, or an open field's math, may have changed while Lean was answering.
  const editing = (s: typeof state) => s.field(mathState).editing?.lean
  if (found === null || view.state.doc !== state.doc || editing(view.state) !== editing(state)) return
  const from = pos
  const to = fromTextWithField(state, found)
  if (to === from) return
  const { back } = view.state.field(jumps)
  view.dispatch({ effects: setJumps.of({ back: [...back, from].slice(-MAX_JUMPS), forward: [] }) })
  moveTo(view, to)
}

/** Goes back (or forward) through the page's jumps, or the host's history once they're used up. */
const goBack = (isBack: boolean, navigate: Navigate | undefined) => (view: EditorView) => {
  const { back, forward } = view.state.field(jumps)
  const [from, to] = isBack ? [back, forward] : [forward, back]
  const target = from.at(-1)
  if (target === undefined) {
    if (!navigate) return false
    navigate(isBack ? 'back' : 'forward')
    return true
  }
  const moved = { from: from.slice(0, -1), to: [...to, cursor(view)] }
  view.dispatch({ effects: setJumps.of(isBack ? { back: moved.from, forward: moved.to } : { back: moved.to, forward: moved.from }) })
  moveTo(view, target)
  return true
}

const isMac = () => navigator.platform.startsWith('Mac')

export const goToDefinition = (ask: AskDefinition, navigate?: Navigate): Extension => [
  jumps,
  // Before the default keys, which have Alt+← and Alt+→ moving by syntax: in VS Code they're Go Back and Go Forward.
  Prec.high(
    keymap.of([
      {
        key: 'F12',
        run: (view) => {
          void goToDefinitionAt(view, cursor(view), ask)
          return true
        },
      },
      { key: 'Alt-ArrowLeft', mac: 'Ctrl--', linux: 'Ctrl-Alt--', run: goBack(true, navigate) },
      { key: 'Alt-ArrowRight', mac: 'Ctrl-Shift--', linux: 'Ctrl-Shift--', run: goBack(false, navigate) },
    ]),
  ),
  EditorView.domEventHandlers({
    mousedown(event, view) {
      const isModClick = isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      if (event.button !== 0 || !isModClick || event.shiftKey || event.altKey) return false
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
      if (pos === null || isInDrawnMath(view.state, pos)) return false
      event.preventDefault()
      void goToDefinitionAt(view, pos, ask)
      return true
    },
  }),
]
