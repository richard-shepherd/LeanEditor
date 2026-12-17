/** The whole-file view: Lean source with the maths drawn in place. Changes are saved to the file opened on the command line. */
import { isolateHistory } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { EditorView, drawSelection, lineNumbers, scrollPastEnd } from '@codemirror/view'
import { startFilePicker, type SourceFile } from '../ui/files.ts'
import type { SaveRequest, SaveResult } from '../ui/fileUpdate.ts'
import '../ui/style.css'
import { FileSync, type SyncStatus } from './fileSync.ts'
import { highlighting, longLines } from './highlighting.ts'
import { indentGuides } from './indentGuides.ts'
import { normalise } from './lineEndings.ts'
import { changesSavedText, incomingChange, keepFieldIfReplaced, maths, textWithField } from './maths.ts'
import { startMathsLook } from './mathsLook.ts'
import { textEditing } from './textEditing.ts'

const view = new EditorView({ parent: document.querySelector('#editor')! })
let shown: SourceFile | undefined
/** The files that aren't being shown, as they were left. */
const states = new Map<SourceFile, EditorState>()
/** The file opened on the command line. The examples are never saved. */
let opened: { file: SourceFile; sync: FileSync } | undefined

const statusLine = document.querySelector('#status')!
const conflictBanner = document.querySelector<HTMLElement>('#conflict')!
let status: SyncStatus = { kind: 'saved' }

function showStatus() {
  const isOpened = shown !== undefined && shown === opened?.file
  const texts = { saved: 'Saved', unsaved: 'Saving…', conflict: 'Not saved', error: '' }
  statusLine.textContent = !isOpened
    ? "Example: changes aren't saved"
    : status.kind === 'error'
      ? `Not saved: ${status.message}. Trying again…`
      : texts[status.kind]
  statusLine.classList.toggle('problem', isOpened && (status.kind === 'error' || status.kind === 'conflict'))
  conflictBanner.hidden = !isOpened || status.kind !== 'conflict'
}

const stateOf = (file: SourceFile): EditorState =>
  file === shown ? view.state : (states.get(file) ?? createState(file.text))

const createState = (text: string) =>
  EditorState.create({
    doc: normalise(text),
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
      EditorView.updateListener.of((update) => {
        if (changesSavedText(update) && shown === opened?.file) opened?.sync.edited()
      }),
    ],
  })

function setText(file: SourceFile, text: string) {
  const state = stateOf(file)
  const incoming = incomingChange(state, text)
  if (!incoming) return
  const { changes, effects } = incoming
  // Undo can then bring back edits that the new version of the file replaced.
  const annotations = isolateHistory.of('full')
  if (file !== shown) states.set(file, state.update({ changes, effects, annotations }).state)
  // Keeps the same text at the top of the window when lines are added or removed above it.
  else view.dispatch({ changes, annotations, effects: [...effects, view.scrollSnapshot().map(changes) ?? []].flat() })
}

async function save(request: SaveRequest): Promise<SaveResult> {
  const body = JSON.stringify(request)
  const response = await fetch('/api/file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    // Lets a save finish after the page is closed. Browsers only allow this for small requests.
    keepalive: body.length < MAX_KEEPALIVE,
  })
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  return (await response.json()) as SaveResult
}
/** The browser's limit is 64 KB, and Lean's symbols take up to 4 bytes each. */
const MAX_KEEPALIVE = 16_000

startMathsLook(() => view.requestMeasure())

startFilePicker(
  (file) => {
    if (file === shown) return
    const state = stateOf(file)
    if (shown) states.set(shown, view.state)
    shown = file
    states.delete(file)
    if (file.version !== undefined && !opened) {
      const sync = new FileSync(
        { version: file.version, text: file.text },
        {
          getText: () => textWithField(stateOf(file)),
          setText: (text) => setText(file, text),
          beforeReload: (text) => {
            if (file === shown) keepFieldIfReplaced(view, text)
          },
          save,
          show: (newStatus) => {
            status = newStatus
            showStatus()
          },
        },
      )
      opened = { file, sync }
    }
    view.setState(state)
    view.scrollDOM.scrollTop = 0
    showStatus()
  },
  ({ version, text }) => opened?.sync.received({ version, text }),
)

conflictBanner.querySelector('#take-file')!.addEventListener('click', () => opened?.sync.resolve('file'))
conflictBanner.querySelector('#keep-mine')!.addEventListener('click', () => opened?.sync.resolve('editor'))

// Switching to VS Code is when the changes matter there.
window.addEventListener('blur', () => void opened?.sync.saveNow())

// Everything is saved already, and the browser would save the web page.
window.addEventListener(
  'keydown',
  (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') event.preventDefault()
  },
  { capture: true },
)

window.addEventListener('beforeunload', (event) => {
  if (!opened?.sync.isUnsaved) return
  void opened.sync.saveNow()
  const canFinish = status.kind === 'unsaved' && opened.file.text.length < MAX_KEEPALIVE / 2
  if (!canFinish) event.preventDefault()
})
