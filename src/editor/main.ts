/** The whole-file view: Lean source with the maths drawn in place. Both can be edited, but changes aren't saved to the file yet. */
import { isolateHistory } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'
import { startFilePicker, type SourceFile } from '../ui/files.ts'
import '../ui/style.css'
import { highlighting } from './highlighting.ts'
import { maths } from './maths.ts'
import { minimalChange } from './minimalChange.ts'
import { textEditing } from './textEditing.ts'

const view = new EditorView({ parent: document.querySelector('#editor')! })
let shown: SourceFile | undefined

startFilePicker((file) => {
  // CodeMirror always uses \n, so comparisons need to as well.
  const text = file.text.replace(/\r\n?/g, '\n')
  if (file === shown) {
    const change = minimalChange(view.state.doc.toString(), text)
    if (!change) return
    // Keeps the same text at the top of the window when lines are added or removed above it.
    const changes = view.state.changes(change)
    view.dispatch({
      changes,
      effects: view.scrollSnapshot().map(changes) ?? [],
      // Undo can then bring back edits that the new version of the file replaced.
      annotations: isolateHistory.of('full'),
    })
    return
  }
  shown = file
  view.setState(
    EditorState.create({ doc: text, extensions: [lineNumbers(), maths, textEditing, highlighting] }),
  )
  view.scrollDOM.scrollTop = 0
})
