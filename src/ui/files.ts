import type { FileUpdate, FileVersion } from './fileUpdate.ts'

export interface SourceFile {
  name: string
  text: string
  /** Only for the file opened on the command line. */
  version?: number
}

const fixtures: SourceFile[] = Object.entries(
  import.meta.glob<string>('../../test/fixtures/*.lean', { query: '?raw', import: 'default', eager: true }),
).map(([path, text]) => ({ name: path.split('/').at(-1)!, text }))

/**
 * Fills `#files` with a button for the file opened on the command line, if any, and one for each
 * fixture. Calls `show` when a file is chosen. When the opened file changes on disk, calls `update`
 * if it's given, whichever file is chosen. Otherwise calls `show` again, if it's the chosen one.
 * Connection and read problems go in `#problem`.
 */
export function startFilePicker(show: (file: SourceFile) => void, update?: (version: FileVersion) => void) {
  const nav = document.querySelector('#files')!
  const problem = document.querySelector('#problem')!

  const addFile = (file: SourceFile, position: 'prepend' | 'append') => {
    const button = document.createElement('button')
    button.textContent = file.name
    button.addEventListener('click', () => {
      nav.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
      button.setAttribute('aria-pressed', 'true')
      show(file)
    })
    nav[position](button)
    return button
  }

  const fixtureButtons = fixtures.map((file) => addFile(file, 'append'))

  let opened: { file: SourceFile; button: HTMLButtonElement } | undefined
  const events = new EventSource('/api/file')
  events.onmessage = (event: MessageEvent<string>) => {
    const latest = JSON.parse(event.data) as FileUpdate
    if ('error' in latest) {
      problem.textContent = `Can't read ${latest.name}: ${latest.error}`
      return
    }
    problem.textContent = ''
    if (!opened) {
      const file = { ...latest }
      opened = { file, button: addFile(file, 'prepend') }
      opened.button.click()
      return
    }
    Object.assign(opened.file, latest)
    if (update) update(latest)
    else if (opened.button.getAttribute('aria-pressed') === 'true') show(opened.file)
  }
  events.onerror = () => {
    // The browser gives up if the server has no file open. Otherwise it keeps trying.
    if (events.readyState === EventSource.CLOSED) fixtureButtons[0]?.click()
    else problem.textContent = 'Lost the connection to the server. Retrying…'
  }
  events.onopen = () => (problem.textContent = '')
}
