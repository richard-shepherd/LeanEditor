import type { FileUpdate } from './fileUpdate.ts'

export interface SourceFile {
  name: string
  text: string
}

const fixtures: SourceFile[] = Object.entries(
  import.meta.glob<string>('../../test/fixtures/*.lean', { query: '?raw', import: 'default', eager: true }),
).map(([path, text]) => ({ name: path.split('/').at(-1)!, text }))

/**
 * Fills `#files` with a button for the file opened on the command line, if any, and one for each
 * fixture. Calls `show` when a file is chosen, and again when the chosen file changes on disk.
 * Connection and read problems go in `#problem`.
 */
export function startFilePicker(show: (file: SourceFile) => void) {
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
    const update = JSON.parse(event.data) as FileUpdate
    if ('error' in update) {
      problem.textContent = `Can't read ${update.name}: ${update.error}`
      return
    }
    problem.textContent = ''
    if (!opened) {
      const file = { ...update }
      opened = { file, button: addFile(file, 'prepend') }
      opened.button.click()
      return
    }
    opened.file.text = update.text
    if (opened.button.getAttribute('aria-pressed') === 'true') show(opened.file)
  }
  events.onerror = () => {
    // The browser gives up if the server has no file open. Otherwise it keeps trying.
    if (events.readyState === EventSource.CLOSED) fixtureButtons[0]?.click()
    else problem.textContent = 'Lost the connection to the server. Retrying…'
  }
  events.onopen = () => (problem.textContent = '')
}
