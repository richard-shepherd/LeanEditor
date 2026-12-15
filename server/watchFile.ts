import { watch } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

const SETTLE_MS = 50

/**
 * Calls `onChange` with the file's text each time its content changes on disk, or `onError` if
 * it can't be read. Watches the folder, because some editors save by replacing the file, which
 * would end a watch on the file itself. Returns a function that stops watching.
 */
export function watchFile(
  path: string,
  onChange: (text: string) => void,
  onError: (message: string) => void,
): () => void {
  const name = basename(path).toLowerCase()
  let last: string | undefined
  let timer: NodeJS.Timeout | undefined
  let stopped = false

  const check = async () => {
    try {
      const text = await readFile(path, 'utf8')
      if (stopped || text === last) return
      last = text
      onChange(text)
    } catch (e) {
      if (stopped) return
      last = undefined
      onError((e as Error).message)
    }
  }

  const watcher = watch(dirname(path), (_event, changed) => {
    if (changed && changed.toLowerCase() !== name) return
    // One save can raise several events, and the first may arrive while the file is half written.
    clearTimeout(timer)
    timer = setTimeout(() => void check(), SETTLE_MS)
  })
  watcher.on('error', (e) => onError(e.message))
  void check()

  return () => {
    stopped = true
    clearTimeout(timer)
    watcher.close()
  }
}
