import type { FileVersion, SaveRequest, SaveResult } from '../ui/fileUpdate.ts'
import { normalise, withLineEndings } from './lineEndings.ts'
import { bringIn, tidy } from './tidy.ts'

export type SyncStatus =
  | { kind: 'saved' | 'unsaved' }
  /** The file changed elsewhere while there were unsaved edits. Nothing is saved until one side is chosen. */
  | { kind: 'conflict' }
  | { kind: 'error'; message: string }

/** What syncing needs from the editor and the server. Text in the editor has `\n` line endings. */
export interface SyncHost {
  getText(): string
  setText(text: string): void
  /** Called when `text` is about to come in, to finish off any edit in progress that it would replace. */
  beforeReload(text: string): void
  save(request: SaveRequest): Promise<SaveResult>
  show(status: SyncStatus): void
}

export const SAVE_DELAY_MS = 300
const RETRY_MS = 2000

/** Keeps the editor and the file on disk the same, without either overwriting the other's changes unasked. */
export class FileSync {
  private readonly host: SyncHost
  /** The file as last read or saved. There's something to save if `newText` is different from this. */
  private disk: FileVersion
  private conflict: FileVersion | undefined
  private isSaving = false
  /** An update that came in during a save. */
  private waiting: FileVersion | undefined
  /** What was sent to be saved, if the answer got lost. It shows whether the next change is our own. */
  private sent: string | undefined
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(disk: FileVersion, host: SyncHost) {
    this.disk = disk
    this.host = host
    host.show({ kind: 'saved' })
  }

  get isUnsaved(): boolean {
    return this.newText() !== this.disk.text
  }

  /** To be called after each change to the editor's text. */
  edited() {
    if (this.conflict) return
    if (this.isUnsaved) this.saveLater()
    else if (!this.isSaving) {
      clearTimeout(this.timer)
      this.host.show({ kind: 'saved' })
    }
  }

  async saveNow(): Promise<void> {
    clearTimeout(this.timer)
    if (this.isSaving || this.conflict) return
    const text = this.newText()
    if (text === this.disk.text) return this.host.show({ kind: 'saved' })

    this.isSaving = true
    let result: SaveResult
    try {
      result = await this.host.save({ version: this.disk.version, text })
    } catch (e) {
      result = { error: (e as Error).message }
    }
    this.isSaving = false
    this.sent = 'error' in result ? text : undefined

    if ('saved' in result) this.disk = { version: result.saved, text }
    else if ('conflict' in result) this.wait(result.conflict)
    const { waiting } = this
    this.waiting = undefined
    if (waiting) this.received(waiting)
    if (this.conflict) return
    if ('error' in result && this.isUnsaved) {
      this.host.show({ kind: 'error', message: result.error })
      this.timer = setTimeout(() => void this.saveNow(), RETRY_MS)
    } else this.edited()
  }

  /** To be called with the file's text whenever the server sends it. */
  received(update: FileVersion) {
    if (this.isSaving) return this.wait(update)
    if (update.version <= (this.conflict ?? this.disk).version) return
    const isOurs = update.text === this.sent
    this.sent = undefined
    if (isOurs || update.text === this.disk.text) {
      this.disk = update
      this.conflict = undefined
      return this.edited()
    }
    const theirs = normalise(update.text)
    const text = this.isUnsaved ? theirs : bringIn(this.host.getText(), normalise(this.disk.text), theirs)
    this.host.beforeReload(text)
    const now = this.host.getText()
    const isSame = now === text || tidy(now) === theirs
    if (this.isUnsaved && !isSame) {
      clearTimeout(this.timer)
      this.conflict = update
      return this.host.show({ kind: 'conflict' })
    }
    this.disk = update
    this.conflict = undefined
    if (!isSame) this.host.setText(text)
    this.edited()
  }

  /** Settles a conflict, by taking the file's text or by saving the editor's over it. */
  resolve(keep: 'file' | 'editor') {
    if (!this.conflict) return
    this.disk = this.conflict
    this.conflict = undefined
    if (keep === 'file') {
      this.host.setText(normalise(this.disk.text))
      this.edited()
    } else void this.saveNow()
  }

  /** What the file should contain. It's only tidied if there are edits, so looking at a file never changes it. */
  private newText(): string {
    const text = this.host.getText()
    return text === normalise(this.disk.text) ? this.disk.text : withLineEndings(this.disk.text, tidy(text))
  }

  private wait(update: FileVersion) {
    if (!this.waiting || update.version > this.waiting.version) this.waiting = update
  }

  private saveLater() {
    clearTimeout(this.timer)
    this.host.show({ kind: 'unsaved' })
    this.timer = setTimeout(() => void this.saveNow(), SAVE_DELAY_MS)
  }
}
