/**
 * The playground's host: the page is served by our own server, which has a Lean file open (from the
 * command line), and the test fixtures are shown as examples. Edits to the opened file are saved to it.
 */
import { startFilePicker, type SourceFile } from '../ui/files.ts'
import type { SaveRequest, SaveResult } from '../ui/fileUpdate.ts'
import { FileSync, type SyncStatus } from './fileSync.ts'
import type { EditorHost, Page, PageFile } from './host.ts'

export function playgroundHost(): EditorHost {
  let page: Page
  let shown: PageFile | undefined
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

  function show(file: SourceFile) {
    if (file === shown) return
    if (file.version !== undefined && !opened) {
      const sync = new FileSync(
        { version: file.version, text: file.text },
        {
          getText: () => page.textOf(file),
          setText: (text) => page.setText(file, text),
          beforeReload: (text) => page.beforeReload(file, text),
          save,
          show: (newStatus) => {
            status = newStatus
            showStatus()
          },
        },
      )
      opened = { file, sync }
    }
    shown = file
    page.show(file)
    showStatus()
  }

  function start(started: Page) {
    page = started
    startFilePicker(show, ({ version, text }) => opened?.sync.received({ version, text }))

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
  }

  return {
    editable: true,
    hasLean: false,
    start,
    edited(file) {
      if (file === opened?.file) opened.sync.edited()
    },
  }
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
