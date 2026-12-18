/** The editor itself: Lean source with the maths drawn in place. Its host decides what file it shows. */
import { isolateHistory } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { EditorView, drawSelection, lineNumbers, scrollPastEnd } from '@codemirror/view'
import '../ui/style.css'
import { highlighting, longLines } from './highlighting.ts'
import type { EditorHost, Page, PageFile } from './host.ts'
import { indentGuides } from './indentGuides.ts'
import { normalise } from './lineEndings.ts'
import { changesSavedText, incomingChange, keepFieldIfReplaced, maths, textWithField } from './maths.ts'
import { startMathsLook } from './mathsLook.ts'
import { textEditing } from './textEditing.ts'

/** Starts the editor in `#editor`, and hands it to `host`. */
export function startPage(host: EditorHost) {
  const view = new EditorView({ parent: document.querySelector('#editor')! })
  let shown: PageFile | undefined
  /** The files that aren't being shown, as they were left. */
  const states = new Map<PageFile, EditorState>()

  const stateOf = (file: PageFile): EditorState =>
    file === shown ? view.state : (states.get(file) ?? createState(file))

  const createState = (file: PageFile) =>
    EditorState.create({
      doc: normalise(file.text),
      extensions: [
        lineNumbers(),
        // The browser's own highlighting of selected text leaves out the maths.
        drawSelection(),
        scrollPastEnd(),
        maths,
        textEditing,
        highlighting,
        longLines,
        indentGuides,
        EditorState.readOnly.of(!host.editable),
        EditorView.editable.of(host.editable),
        EditorView.updateListener.of((update) => {
          if (changesSavedText(update) && file === shown) host.edited(file)
        }),
      ],
    })

  const page: Page = {
    show(file) {
      if (file === shown) return
      const state = stateOf(file)
      if (shown) states.set(shown, view.state)
      shown = file
      states.delete(file)
      view.setState(state)
      view.scrollDOM.scrollTop = 0
    },

    textOf: (file) => textWithField(stateOf(file)),

    setText(file, text) {
      const state = stateOf(file)
      const incoming = incomingChange(state, text)
      if (!incoming) return
      const { changes, effects } = incoming
      // Undo can then bring back edits that the new version of the file replaced.
      const annotations = isolateHistory.of('full')
      if (file !== shown) states.set(file, state.update({ changes, effects, annotations }).state)
      // Keeps the same text at the top of the window when lines are added or removed above it.
      else view.dispatch({ changes, annotations, effects: [...effects, view.scrollSnapshot().map(changes) ?? []].flat() })
    },

    beforeReload(file, text) {
      if (file === shown) keepFieldIfReplaced(view, text)
    },
  }

  startMathsLook(() => view.requestMeasure())
  host.start(page)
}
