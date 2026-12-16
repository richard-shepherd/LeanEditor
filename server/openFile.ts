import { watch, type FSWatcher } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import type { FileUpdate, SaveRequest, SaveResult } from '../src/ui/fileUpdate.ts'

const SETTLE_MS = 50

/** The file being edited. Reports each change to its content, whoever makes it, and saves new text. */
export class OpenFile {
  private readonly path: string
  private readonly name: string
  private readonly watcher: FSWatcher
  private readonly listeners = new Set<(update: FileUpdate) => void>()
  private current: FileUpdate | undefined
  /** Starting from the time keeps versions in order when the server is restarted. */
  private version = Date.now()
  private timer: NodeJS.Timeout | undefined
  /** Reads and writes happen one at a time, so that a version always goes with the right text. */
  private queue: Promise<unknown> = Promise.resolve()

  constructor(path: string) {
    this.path = path
    this.name = basename(path)
    // Watches the folder, because some editors save by replacing the file, which would end a watch
    // on the file itself.
    this.watcher = watch(dirname(path), (_event, changed) => {
      if (changed && changed.toLowerCase() !== this.name.toLowerCase()) return
      // One save can raise several events, and the first may arrive while the file is half written.
      clearTimeout(this.timer)
      this.timer = setTimeout(() => void this.inTurn(this.read), SETTLE_MS)
    })
    this.watcher.on('error', (e) => this.report({ name: this.name, error: e.message }))
    void this.inTurn(this.read)
  }

  /** Calls `listener` with the file as it is now, and after each change. Returns a function that stops this. */
  subscribe(listener: (update: FileUpdate) => void): () => void {
    this.listeners.add(listener)
    if (this.current) listener(this.current)
    return () => this.listeners.delete(listener)
  }

  save = ({ version, text }: SaveRequest): Promise<SaveResult> =>
    this.inTurn(async () => {
      // The file may have changed too recently for the watcher to have noticed.
      const current = await this.read()
      if ('error' in current) return { error: current.error }
      if (version !== current.version) return { conflict: { version: current.version, text: current.text } }
      if (text !== current.text) {
        try {
          await writeFile(this.path, text)
        } catch (e) {
          return { error: (e as Error).message }
        }
        this.report({ name: this.name, version: ++this.version, text })
      }
      return { saved: this.version }
    })

  close() {
    clearTimeout(this.timer)
    this.watcher.close()
    this.listeners.clear()
  }

  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task)
    this.queue = result.catch(() => {})
    return result
  }

  private read = async (): Promise<FileUpdate> => {
    let update: FileUpdate
    try {
      // Saving text that had been decoded wrongly would damage the file, so this has to be strict.
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(this.path))
      if (this.current && 'text' in this.current && this.current.text === text) return this.current
      update = { name: this.name, version: ++this.version, text }
    } catch (e) {
      const error = e instanceof TypeError ? "it isn't UTF-8 text" : (e as Error).message
      if (this.current && 'error' in this.current && this.current.error === error) return this.current
      update = { name: this.name, error }
    }
    this.report(update)
    return update
  }

  private report(update: FileUpdate) {
    this.current = update
    for (const listener of this.listeners) listener(update)
  }
}
